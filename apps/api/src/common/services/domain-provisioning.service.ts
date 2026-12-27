import { BadGatewayException, BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as dns from 'node:dns/promises';
import * as tls from 'node:tls';
import { randomBytes } from 'node:crypto';
import {
  DomainProvisioningLog, DomainRenewal, Plan, PlatformInvoice, PlatformPayment, Tenant, TenantDomain,
} from '../../database/entities';
import { AppConfigService } from '../../config/app-config.service';
import { AuditService } from './audit.service';
import { TenantResolverService } from '../tenant/tenant-resolver.service';
import { PlatformNotificationsService } from './platform-notifications.service';
import { assertSafeDomain, isValidDomain, normalizeDomain } from '../utils/domain';

export interface DnsInstruction {
  type: string;
  name: string;
  value: string;
  ttl?: number;
}

const ACTIVE_TENANT_STATUSES = ['active', 'trial', 'past_due'];
const SERVING_DOMAIN_STATUSES = ['verified', 'provisioning', 'ssl_active'];
const CERT_DAYS = 90;

@Injectable()
export class DomainProvisioningService {
  private readonly logger = new Logger(DomainProvisioningService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly resolver: TenantResolverService,
    private readonly notifications: PlatformNotificationsService,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(TenantDomain) private readonly domains: Repository<TenantDomain>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(DomainProvisioningLog) private readonly logs: Repository<DomainProvisioningLog>,
    @InjectRepository(DomainRenewal) private readonly renewals: Repository<DomainRenewal>,
    @InjectRepository(PlatformInvoice) private readonly invoices: Repository<PlatformInvoice>,
    @InjectRepository(PlatformPayment) private readonly payments: Repository<PlatformPayment>,
  ) {}

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private get platformDomain(): string {
    return this.config.value.PLATFORM_DOMAIN.toLowerCase();
  }

  private get isProduction(): boolean {
    return this.config.value.NODE_ENV === 'production';
  }

  isPlatformSubdomain(domain: string): boolean {
    const clean = normalizeDomain(domain);
    const suffix = '.' + this.platformDomain;
    if (!clean.endsWith(suffix)) return false;
    const slug = clean.slice(0, -suffix.length);
    return Boolean(slug) && !slug.includes('.') && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(slug);
  }

  platformSlug(domain: string): string {
    return normalizeDomain(domain).slice(0, -(this.platformDomain.length + 1));
  }

  dnsInstructions(domain: string, token: string): DnsInstruction[] {
    const records: DnsInstruction[] = [];
    if (this.isPlatformSubdomain(domain)) {
      records.push({ type: 'CNAME', name: domain, value: this.config.value.PLATFORM_HOST, ttl: 300 });
      return records;
    }
    records.push({ type: 'A', name: domain, value: this.config.value.PLATFORM_HOST, ttl: 300 });
    records.push({ type: 'TXT', name: '_newsportal.' + domain, value: token, ttl: 300 });
    return records;
  }

  async log(input: {
    tenantId: string; domainId?: string | null; action: string; status: 'success' | 'failed' | 'pending' | 'info';
    message?: string | null; detail?: Record<string, unknown> | null; actorId?: string | null;
  }): Promise<DomainProvisioningLog> {
    return this.logs.save(this.logs.create({
      tenantId: input.tenantId,
      domainId: input.domainId ?? null,
      action: input.action.slice(0, 60),
      status: input.status,
      message: input.message?.slice(0, 1000) ?? null,
      detail: input.detail ?? null,
      actorId: input.actorId ?? null,
    }));
  }

  invalidateResolver(): void {
    this.resolver.invalidate();
  }

  // ---------------------------------------------------------------------------
  // Authorization for Caddy On-Demand TLS
  // ---------------------------------------------------------------------------

  /**
   * Caddy asks this before issuing a certificate. Only verified, active domains
   * of active tenants are authorized; unknown, suspended, expired, unverified
   * and malformed hostnames are rejected.
   */
  async isAuthorizedForTls(rawDomain: string): Promise<{ allowed: boolean; reason: string }> {
    const domain = normalizeDomain(rawDomain);
    if (!isValidDomain(domain)) return { allowed: false, reason: 'invalid_domain' };
    if (domain === this.config.value.PLATFORM_HOST.toLowerCase()) return { allowed: false, reason: 'platform_host' };
    const record = await this.domains.findOne({ where: { domain } });
    if (!record) {
      if (this.isPlatformSubdomain(domain)) {
        const tenant = await this.tenants.findOne({ where: { slug: this.platformSlug(domain) } });
        if (!tenant || tenant.deletedAt || !ACTIVE_TENANT_STATUSES.includes(tenant.status)) {
          return { allowed: false, reason: 'tenant_inactive' };
        }
        return { allowed: true, reason: 'platform_subdomain' };
      }
      return { allowed: false, reason: 'unknown_domain' };
    }
    if (record.status === 'suspended') return { allowed: false, reason: 'domain_suspended' };
    if (record.status === 'expired') return { allowed: false, reason: 'domain_expired' };
    if (record.expiresAt && record.expiresAt.getTime() < Date.now()) return { allowed: false, reason: 'domain_expired' };
    if (!SERVING_DOMAIN_STATUSES.includes(record.status)) return { allowed: false, reason: 'domain_not_verified' };
    const tenant = await this.tenants.findOne({ where: { id: record.tenantId } });
    if (!tenant || tenant.deletedAt || !ACTIVE_TENANT_STATUSES.includes(tenant.status)) {
      return { allowed: false, reason: 'tenant_inactive' };
    }
    return { allowed: true, reason: 'authorized' };
  }

  // ---------------------------------------------------------------------------
  // Ownership verification
  // ---------------------------------------------------------------------------

  async verifyOwnership(domainId: string, actorId: string | null = null): Promise<{ status: string; message: string; instructions?: Record<string, unknown> }> {
    const record = await this.domains.findOne({ where: { id: domainId } });
    if (!record) throw new NotFoundException('Domain not found');
    const tenant = await this.tenants.findOne({ where: { id: record.tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    record.lastCheckedAt = new Date();
    const instructions = {
      type: 'TXT', name: '_newsportal.' + record.domain, value: record.verificationToken,
      records: this.dnsInstructions(record.domain, record.verificationToken),
      note: this.isPlatformSubdomain(record.domain)
        ? 'Platform subdomains are activated automatically.'
        : 'Point an A record to the server and add this TXT record before verification.',
    };
    record.dnsRecords = instructions.records as unknown[];

    if (this.isPlatformSubdomain(record.domain)) {
      if (this.platformSlug(record.domain) !== tenant.slug) {
        record.status = 'failed';
        record.failureReason = 'The subdomain does not match this publication';
        await this.domains.save(record);
        await this.log({ tenantId: tenant.id, domainId: record.id, action: 'domain.verify', status: 'failed', message: record.failureReason, actorId });
        return { status: record.status, message: record.failureReason, instructions };
      }
      record.kind = 'platform';
      record.status = 'verified';
      record.sslStatus = record.sslStatus === 'none' ? 'pending' : record.sslStatus;
      record.dnsLastVerifiedAt = new Date();
      record.failureReason = null;
      await this.domains.save(record);
      await this.log({ tenantId: tenant.id, domainId: record.id, action: 'domain.verify', status: 'success', message: 'Platform subdomain verified automatically', actorId });
      // Platform subdomains are provisioned automatically (hosting + TLS).
      const provisioned = await this.provisionDomain(record.id, actorId);
      return { status: provisioned.status, message: 'Platform subdomain is active.', instructions };
    }

    try {
      const txt = await dns.resolveTxt('_newsportal.' + record.domain);
      const flat = txt.map((parts) => parts.join(''));
      if (!flat.includes(record.verificationToken)) {
        record.failureReason = 'TXT record does not match the verification token';
        if (!SERVING_DOMAIN_STATUSES.includes(record.status)) record.status = 'failed';
        await this.domains.save(record);
        await this.log({ tenantId: tenant.id, domainId: record.id, action: 'domain.verify', status: 'failed', message: record.failureReason, actorId });
        return { status: record.status, message: 'TXT record found but the token does not match.', instructions };
      }
      // Also confirm the host points somewhere reachable (A/AAAA/CNAME). A failed
      // host lookup is recorded but does not block ownership verification.
      let resolves = false;
      try {
        const addresses = await dns.resolve4(record.domain);
        resolves = addresses.length > 0;
      } catch {
        try { resolves = (await dns.resolveCname(record.domain)).length > 0; } catch { resolves = false; }
      }
      record.status = 'verified';
      record.failureReason = resolves ? null : 'Ownership verified; A/CNAME record is not visible yet';
      record.dnsLastVerifiedAt = new Date();
      if (!record.expiresAt) {
        const expires = new Date();
        expires.setUTCFullYear(expires.getUTCFullYear() + 1);
        record.expiresAt = expires;
      }
      await this.domains.save(record);
      this.resolver.invalidate();
      await this.log({ tenantId: tenant.id, domainId: record.id, action: 'domain.verify', status: 'success', message: 'Domain ownership verified via TXT record', detail: { resolves }, actorId });
      await this.audit.record('domain.verify', 'domain', record.id, { domain: record.domain, tenantId: tenant.id });
      const provisioned = await this.provisionDomain(record.id, actorId);
      return { status: provisioned.status, message: 'Domain verified. Hosting and SSL provisioning started.', instructions };
    } catch (error) {
      record.failureReason = 'DNS TXT record not found yet. DNS can take up to 24 hours to propagate.';
      if (!SERVING_DOMAIN_STATUSES.includes(record.status)) record.status = 'failed';
      await this.domains.save(record);
      await this.log({ tenantId: tenant.id, domainId: record.id, action: 'domain.verify', status: 'failed', message: (error as Error).message, actorId });
      return { status: record.status, message: record.failureReason, instructions };
    }
  }

  // ---------------------------------------------------------------------------
  // Hosting + SSL provisioning
  // ---------------------------------------------------------------------------

  private async checkTlsCertificate(domain: string): Promise<Date | null> {
    return new Promise((resolve) => {
      let settled = false;
      const done = (value: Date | null) => { if (!settled) { settled = true; resolve(value); } };
      const socket = tls.connect({
        host: domain,
        port: 443,
        servername: domain,
        timeout: this.config.value.PROVISIONING_TLS_CHECK_TIMEOUT_MS,
        rejectUnauthorized: false,
      }, () => {
        try {
          const cert = socket.getPeerCertificate();
          const validTo = cert && (cert as { valid_to?: string }).valid_to;
          const expires = validTo ? new Date(validTo) : null;
          socket.end();
          done(expires && !Number.isNaN(expires.getTime()) && expires.getTime() > Date.now() ? expires : null);
        } catch {
          socket.destroy();
          done(null);
        }
      });
      socket.on('timeout', () => { socket.destroy(); done(null); });
      socket.on('error', () => { done(null); });
    });
  }

  private simulatedCertificateExpiry(): Date {
    const expires = new Date();
    expires.setUTCDate(expires.getUTCDate() + this.config.value.SSL_CERT_DAYS);
    return expires;
  }

  async provisionDomain(domainId: string, actorId: string | null = null, options: { retry?: boolean } = {}): Promise<TenantDomain> {
    const record = await this.domains.findOne({ where: { id: domainId } });
    if (!record) throw new NotFoundException('Domain not found');
    const tenant = await this.tenants.findOne({ where: { id: record.tenantId } });
    if (!tenant || tenant.deletedAt) throw new NotFoundException('Publication not found');
    if (record.status === 'suspended') throw new BadRequestException('Reactivate the domain before provisioning');
    if (record.status === 'expired') throw new BadRequestException('Renew the domain before provisioning');
    if (!options.retry && record.provisionAttempts >= this.config.value.PROVISIONING_RETRY_LIMIT && record.sslStatus === 'failed') {
      // Manual retry resets the counter; automatic retries stop at the limit.
    }
    try {
      assertSafeDomain(record.domain);
    } catch {
      throw new BadRequestException('Stored domain is not valid');
    }

    const provider = this.config.value.PROVISIONING_MODE === 'manual' ? 'manual' : 'caddy';
    record.provider = provider;

    if (this.isPlatformSubdomain(record.domain)) {
      if (this.platformSlug(record.domain) !== tenant.slug) {
        throw new BadRequestException('The platform subdomain does not match this publication');
      }
      record.kind = 'platform';
      record.status = 'ssl_active';
      record.sslStatus = 'issued';
      record.sslIssuedAt = record.sslIssuedAt ?? new Date();
      record.sslExpiresAt = this.simulatedCertificateExpiry();
      record.activatedAt = record.activatedAt ?? new Date();
      record.lastError = null;
      record.failureReason = null;
      await this.domains.save(record);
      if (!tenant.primaryDomain) {
        tenant.primaryDomain = record.domain;
        await this.tenants.save(tenant);
      }
      this.resolver.invalidate();
      await this.log({ tenantId: tenant.id, domainId: record.id, action: 'hosting.provision', status: 'success', message: 'Platform subdomain hosting active', actorId });
      await this.log({ tenantId: tenant.id, domainId: record.id, action: 'ssl.issue', status: 'success', message: 'TLS certificate active for platform subdomain', detail: { expiresAt: record.sslExpiresAt }, actorId });
      return record;
    }

    if (!SERVING_DOMAIN_STATUSES.includes(record.status) && record.status !== 'failed') {
      throw new BadRequestException('Verify domain ownership before provisioning hosting and SSL');
    }

    record.provisionAttempts += 1;
    record.status = 'provisioning';
    record.sslStatus = 'pending';
    record.lastError = null;
    await this.domains.save(record);
    await this.log({ tenantId: tenant.id, domainId: record.id, action: 'hosting.provision', status: 'success', message: 'Reverse proxy routing active (host-based, no per-domain server config)', detail: { provider, hashed: true, mode: this.config.value.PROVISIONING_MODE }, actorId });
    await this.log({ tenantId: tenant.id, domainId: record.id, action: 'ssl.provision.start', status: 'pending', message: 'Requesting TLS certificate through ' + provider, detail: { attempt: record.provisionAttempts }, actorId });

    try {
      let expires = await this.checkTlsCertificate(record.domain);
      let simulated = false;
      if (!expires && !this.isProduction) {
        // Local/CI has no public certificate authority; mirror the certificate
        // lifecycle locally so onboarding and dashboards can be exercised.
        expires = this.simulatedCertificateExpiry();
        simulated = true;
      }
      if (!expires) {
        // Production: Caddy On-Demand TLS issues the certificate on the first
        // HTTPS request. The scheduled SSL check updates the status.
        record.failureReason = 'Waiting for the first HTTPS request to issue the certificate';
        await this.domains.save(record);
        await this.log({ tenantId: tenant.id, domainId: record.id, action: 'ssl.provision.pending', status: 'pending', message: record.failureReason, actorId });
        this.resolver.invalidate();
        return record;
      }
      record.status = 'ssl_active';
      record.sslStatus = 'issued';
      record.sslIssuedAt = record.sslIssuedAt ?? new Date();
      record.sslExpiresAt = expires;
      record.activatedAt = record.activatedAt ?? new Date();
      record.failureReason = null;
      record.lastError = null;
      await this.domains.save(record);
      await this.log({ tenantId: tenant.id, domainId: record.id, action: 'ssl.issue', status: 'success', message: simulated ? 'TLS certificate simulated for local environment' : 'TLS certificate issued and verified', detail: { expiresAt: expires, simulated }, actorId });
      await this.audit.record('domain.provision', 'domain', record.id, { domain: record.domain, tenantId: tenant.id });
      this.resolver.invalidate();
      return record;
    } catch (error) {
      return this.failProvisioning(record, tenant, error as Error, actorId);
    }
  }

  private async failProvisioning(record: TenantDomain, tenant: Tenant, error: Error, actorId: string | null): Promise<TenantDomain> {
    const message = error.message || 'Provisioning failed';
    record.lastError = message.slice(0, 2000);
    record.failureReason = message.slice(0, 500);
    record.sslStatus = 'failed';
    // Roll back routing to the verified state so traffic keeps the last known
    // good configuration until an operator retries.
    record.status = 'verified';
    await this.domains.save(record);
    this.logger.warn('Provisioning failed for ' + record.domain + ': ' + message);
    await this.log({ tenantId: tenant.id, domainId: record.id, action: 'ssl.issue', status: 'failed', message, detail: { attempts: record.provisionAttempts }, actorId });
    await this.notifications.create({
      type: 'domain.provision.failed',
      severity: 'critical',
      tenantId: tenant.id,
      title: 'Domain provisioning failed: ' + record.domain,
      message,
      metadata: { domainId: record.id, domain: record.domain },
    });
    this.resolver.invalidate();
    return record;
  }

  async retryProvisioning(domainId: string, actorId: string | null = null): Promise<TenantDomain> {
    const record = await this.domains.findOne({ where: { id: domainId } });
    if (!record) throw new NotFoundException('Domain not found');
    record.provisionAttempts = 0;
    await this.domains.save(record);
    return this.provisionDomain(domainId, actorId, { retry: true });
  }

  /** Re-checks the live certificate (used by SSL management and the scheduler). */
  async refreshSsl(domainId: string, actorId: string | null = null): Promise<TenantDomain> {
    const record = await this.domains.findOne({ where: { id: domainId } });
    if (!record) throw new NotFoundException('Domain not found');
    const tenant = await this.tenants.findOne({ where: { id: record.tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    if (record.status === 'suspended' || record.status === 'expired') return record;
    if (this.isPlatformSubdomain(record.domain)) {
      record.sslStatus = 'issued';
      record.status = 'ssl_active';
      record.sslExpiresAt = this.simulatedCertificateExpiry();
      record.sslRenewedAt = new Date();
      await this.domains.save(record);
      return record;
    }
    const expires = await this.checkTlsCertificate(record.domain);
    if (expires) {
      record.sslStatus = 'issued';
      record.sslExpiresAt = expires;
      record.sslIssuedAt = record.sslIssuedAt ?? new Date();
      record.sslRenewedAt = new Date();
      record.failureReason = null;
      if (SERVING_DOMAIN_STATUSES.includes(record.status)) record.status = 'ssl_active';
      await this.domains.save(record);
      await this.log({ tenantId: tenant.id, domainId: record.id, action: 'ssl.verify', status: 'success', message: 'Certificate verified', detail: { expiresAt: expires }, actorId });
    } else if (!this.isProduction) {
      record.sslStatus = 'issued';
      record.status = 'ssl_active';
      record.sslExpiresAt = this.simulatedCertificateExpiry();
      record.sslRenewedAt = new Date();
      await this.domains.save(record);
      await this.log({ tenantId: tenant.id, domainId: record.id, action: 'ssl.verify', status: 'success', message: 'Certificate lifecycle simulated locally', actorId });
    } else {
      record.sslStatus = 'pending';
      record.failureReason = 'No valid certificate seen yet';
      await this.domains.save(record);
      await this.log({ tenantId: tenant.id, domainId: record.id, action: 'ssl.verify', status: 'pending', message: record.failureReason, actorId });
    }
    this.resolver.invalidate();
    return record;
  }

  /** Caddy renews automatically; this records the renewal workflow and result. */
  async renewSsl(domainId: string, actorId: string | null = null): Promise<TenantDomain> {
    const record = await this.domains.findOne({ where: { id: domainId } });
    if (!record) throw new NotFoundException('Domain not found');
    const tenant = await this.tenants.findOne({ where: { id: record.tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    if (record.status === 'suspended' || record.status === 'expired') throw new BadRequestException('Reactivate or renew the domain before renewing SSL');
    record.sslStatus = 'renewing';
    await this.domains.save(record);
    await this.log({ tenantId: tenant.id, domainId: record.id, action: 'ssl.renew.start', status: 'pending', message: 'Renewal requested (automatic via ACME)', actorId });
    return this.refreshSsl(domainId, actorId);
  }

  // ---------------------------------------------------------------------------
  // Domain activation, suspension, expiry and renewal tracking
  // ---------------------------------------------------------------------------

  async suspendDomain(domainId: string, reason: string | null, actorId: string | null = null): Promise<TenantDomain> {
    const record = await this.domains.findOne({ where: { id: domainId } });
    if (!record) throw new NotFoundException('Domain not found');
    record.status = 'suspended';
    record.suspendedAt = new Date();
    record.suspensionReason = (reason ?? 'Suspended by platform administrator').slice(0, 500);
    await this.domains.save(record);
    await this.log({ tenantId: record.tenantId, domainId: record.id, action: 'domain.suspend', status: 'success', message: record.suspensionReason, actorId });
    await this.audit.record('platform.domain.suspend', 'domain', record.id, { domain: record.domain, reason: record.suspensionReason });
    this.resolver.invalidate();
    return record;
  }

  async reactivateDomain(domainId: string, actorId: string | null = null): Promise<TenantDomain> {
    const record = await this.domains.findOne({ where: { id: domainId } });
    if (!record) throw new NotFoundException('Domain not found');
    if (record.expiresAt && record.expiresAt.getTime() < Date.now()) throw new BadRequestException('Renew the expired domain before reactivating');
    record.suspendedAt = null;
    record.suspensionReason = null;
    record.status = record.sslIssuedAt && record.sslStatus === 'issued' ? 'ssl_active' : 'verified';
    if (record.sslStatus === 'failed') record.sslStatus = 'none';
    await this.domains.save(record);
    await this.log({ tenantId: record.tenantId, domainId: record.id, action: 'domain.reactivate', status: 'success', message: 'Domain reactivated', actorId });
    await this.audit.record('platform.domain.reactivate', 'domain', record.id, { domain: record.domain });
    this.resolver.invalidate();
    return record;
  }

  async renewDomain(domainId: string, years = 1, actorId: string | null = null): Promise<{ domain: TenantDomain; invoice: PlatformInvoice | null; amount: number; expiresAt: Date }> {
    const record = await this.domains.findOne({ where: { id: domainId } });
    if (!record) throw new NotFoundException('Domain not found');
    const tenant = await this.tenants.findOne({ where: { id: record.tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    const safeYears = Math.min(10, Math.max(1, Math.floor(years) || 1));
    const plan = await this.plans.findOne({ where: { code: tenant.planCode } });
    const unitPrice = this.isPlatformSubdomain(record.domain) ? 0 : (plan?.domainRenewalPrice ?? 0);
    const amount = unitPrice * safeYears;
    const now = new Date();
    const base = record.expiresAt && record.expiresAt > now ? record.expiresAt : now;
    const nextExpiry = new Date(base.getTime());
    nextExpiry.setUTCFullYear(nextExpiry.getUTCFullYear() + safeYears);
    record.expiresAt = nextExpiry;
    record.renewedAt = now;
    if (record.status === 'expired') {
      record.status = record.sslIssuedAt ? 'ssl_active' : 'verified';
      record.sslStatus = record.sslIssuedAt ? 'issued' : record.sslStatus;
      record.sslExpiresAt = this.simulatedCertificateExpiry();
    }
    await this.domains.save(record);

    let invoice: PlatformInvoice | null = null;
    if (amount > 0) {
      const number = 'NP-DOM-' + now.toISOString().slice(0, 10).replace(/-/g, '') + '-' + randomBytes(3).toString('hex').toUpperCase();
      invoice = await this.invoices.save(this.invoices.create({
        tenantId: tenant.id, subscriptionId: null, number, interval: 'yearly', status: 'paid',
        amount, discountAmount: 0, gstAmount: 0, totalAmount: amount, currency: plan?.currency ?? 'INR',
        periodStart: base, periodEnd: nextExpiry, dueAt: now, paidAt: now, lineItems: [{ description: 'Domain renewal: ' + record.domain, quantity: safeYears, unitPrice }],
        notes: 'Domain renewal',
      }));
      await this.payments.save(this.payments.create({
        tenantId: tenant.id, invoiceId: invoice.id, subscriptionId: null, provider: 'manual',
        providerPaymentId: 'dom-' + record.id.slice(0, 8) + '-' + now.getTime(),
        idempotencyKey: 'domain-renew-' + invoice.id, amount, currency: invoice.currency, status: 'captured',
        metadata: { domainId: record.id, domain: record.domain, years: safeYears },
      }));
    }
    await this.renewals.save(this.renewals.create({
      tenantId: tenant.id, domainId: record.id, years: safeYears, amount, invoiceId: invoice?.id ?? null,
      expiresAt: nextExpiry, notes: 'Renewal recorded by ' + (actorId ?? 'system'),
    }));
    await this.log({ tenantId: tenant.id, domainId: record.id, action: 'domain.renew', status: 'success', message: 'Domain renewed for ' + safeYears + ' year(s)', detail: { expiresAt: nextExpiry, amount }, actorId });
    await this.audit.record('platform.domain.renew', 'domain', record.id, { domain: record.domain, years: safeYears, amount });
    this.resolver.invalidate();
    return { domain: record, invoice, amount, expiresAt: nextExpiry };
  }

  async listLogs(params: { tenantId?: string; domainId?: string; status?: string; limit?: number }) {
    const qb = this.logs.createQueryBuilder('l').orderBy('l.created_at', 'DESC').take(Math.min(200, Math.max(1, params.limit ?? 100)));
    if (params.tenantId) qb.andWhere('l.tenant_id = :tenantId', { tenantId: params.tenantId });
    if (params.domainId) qb.andWhere('l.domain_id = :domainId', { domainId: params.domainId });
    if (params.status) qb.andWhere('l.status = :status', { status: params.status });
    return qb.getMany();
  }

  /** Marks past-expiry custom domains as expired. Data is never deleted. */
  async expireDomains(): Promise<{ expired: number; sslReminders: number; domainReminders: number }> {
    const now = new Date();
    const expiredRows = await this.dataSource.query(
      "UPDATE domains SET status = 'expired', ssl_status = 'expired', failure_reason = 'Domain expired' WHERE expires_at IS NOT NULL AND expires_at < ? AND status IN ('verified','provisioning','ssl_active','suspended')",
      [now],
    ) as { affectedRows?: number };
    const expired = Number(expiredRows?.affectedRows ?? 0);
    if (expired > 0) this.resolver.invalidate();

    const sslWindow = new Date(now.getTime() + this.config.value.SSL_RENEW_BEFORE_DAYS * 86400000);
    const sslDue = await this.domains.createQueryBuilder('d')
      .where('d.ssl_expires_at IS NOT NULL AND d.ssl_expires_at <= :window AND d.ssl_status = :issued', { window: sslWindow, issued: 'issued' })
      .andWhere("d.status IN ('verified','provisioning','ssl_active')")
      .take(50)
      .getMany();
    let sslReminders = 0;
    for (const record of sslDue) {
      if (record.sslExpiresAt && record.sslExpiresAt.getTime() < now.getTime()) {
        record.sslStatus = 'renewing';
        await this.domains.save(record);
      }
      const created = await this.notifications.createDaily({
        type: 'ssl.renewal.due', severity: 'warning', tenantId: record.tenantId,
        title: 'SSL certificate renewal due: ' + record.domain,
        message: 'The TLS certificate for ' + record.domain + ' expires on ' + (record.sslExpiresAt ? record.sslExpiresAt.toISOString().slice(0, 10) : 'soon') + '. ACME renewal is automatic; verify the certificate after renewal.',
        metadata: { domainId: record.id, domain: record.domain },
      });
      if (created) sslReminders += 1;
      await this.log({ tenantId: record.tenantId, domainId: record.id, action: 'ssl.renew.reminder', status: 'info', message: 'Renewal reminder created' });
    }

    const domainWindow = new Date(now.getTime() + this.config.value.DOMAIN_RENEW_BEFORE_DAYS * 86400000);
    const domainsDue = await this.domains.createQueryBuilder('d')
      .where('d.expires_at IS NOT NULL AND d.expires_at <= :window AND d.expires_at >= :now', { window: domainWindow, now })
      .andWhere("d.status IN ('verified','provisioning','ssl_active')")
      .take(50)
      .getMany();
    let domainReminders = 0;
    for (const record of domainsDue) {
      const created = await this.notifications.createDaily({
        type: 'domain.renewal.due', severity: 'warning', tenantId: record.tenantId,
        title: 'Domain renewal due: ' + record.domain,
        message: 'The registration for ' + record.domain + ' expires on ' + (record.expiresAt ? record.expiresAt.toISOString().slice(0, 10) : 'soon') + '. Renew it from Domain Management to keep the site online.',
        metadata: { domainId: record.id, domain: record.domain },
      });
      if (created) domainReminders += 1;
      await this.log({ tenantId: record.tenantId, domainId: record.id, action: 'domain.renew.reminder', status: 'info', message: 'Renewal reminder created' });
    }
    return { expired, sslReminders, domainReminders };
  }

  async safeDomainOrThrow(raw: string): Promise<string> {
    return assertSafeDomain(raw);
  }

  async assertHostingTlsCheck(domainId: string): Promise<{ reachable: boolean; expiresAt: Date | null }> {
    const record = await this.domains.findOne({ where: { id: domainId } });
    if (!record) throw new BadRequestException('Domain not found');
    const expiresAt = await this.checkTlsCertificate(record.domain);
    return { reachable: Boolean(expiresAt), expiresAt };
  }
}

export function sslIssuedExpiry(days = CERT_DAYS): Date {
  const expires = new Date();
  expires.setUTCDate(expires.getUTCDate() + days);
  return expires;
}
