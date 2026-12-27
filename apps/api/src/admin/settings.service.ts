import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import { brandingSchema, settingsSchema, RESERVED_SUBDOMAINS } from '@news/shared';
import { DomainProvisioningService } from '../common/services/domain-provisioning.service';
import { assertSafeDomain } from '../common/utils/domain';
import { Tenant, TenantDomain, TenantSubscription, Plan } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { AppConfigService } from '../config/app-config.service';
import { CryptoService } from '../common/services/crypto.service';
import { AuditService } from '../common/services/audit.service';
import { RevalidateService } from './revalidate.service';
import { AdminCommonService } from './admin-common.service';

@Injectable()
export class SettingsService {
  constructor(
    private readonly context: TenantContextService,
    private readonly config: AppConfigService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly revalidate: RevalidateService,
    private readonly common: AdminCommonService,
    private readonly domainProvisioning: DomainProvisioningService,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(TenantDomain) private readonly domains: Repository<TenantDomain>,
    @InjectRepository(TenantSubscription) private readonly subscriptions: Repository<TenantSubscription>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
  ) {}

  private get tenantId(): string { return this.context.getOrThrow().tenantId as string; }

  async overview() {
    const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    const settings = { ...(tenant.settings ?? {}) } as Record<string, unknown>;
    const hasRazorpaySecret = Boolean(settings.razorpayKeySecret);
    delete settings.razorpayKeySecret;
    const subscription = await this.subscriptions.findOne({ where: { tenantId: this.tenantId }, order: { createdAt: 'DESC' } });
    const plan = await this.plans.findOne({ where: { code: tenant.planCode } });
    return {
      tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name, primaryDomain: tenant.primaryDomain, status: tenant.status, planCode: tenant.planCode, trialEndsAt: tenant.trialEndsAt, storageUsedBytes: tenant.storageUsedBytes },
      settings, branding: tenant.branding ?? {}, hasRazorpaySecret,
      subscription, plan, limits: await this.common.planLimits(),
    };
  }

  async updateSettings(input: unknown) {
    const data = settingsSchema.parse(input);
    const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    const next = { ...(tenant.settings ?? {}) } as Record<string, unknown>;
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      if (key === 'razorpayKeySecret') {
        if (value === null || value === '') delete next[key];
        else next[key] = this.crypto.encrypt(String(value));
      } else next[key] = value;
    }
    tenant.settings = next;
    await this.tenants.save(tenant);
    await this.audit.record('settings.update', 'tenant', tenant.id, { keys: Object.keys(data) });
    await this.revalidate.tags(['settings', 'home']);
    return this.overview();
  }

  async updateBranding(input: unknown) {
    const data = brandingSchema.parse(input);
    const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    tenant.branding = { ...(tenant.branding ?? {}), ...data };
    await this.tenants.save(tenant);
    await this.audit.record('branding.update', 'tenant', tenant.id, {});
    await this.revalidate.tags(['settings', 'home']);
    return { branding: tenant.branding };
  }

  async listDomains() {
    const rows = await this.domains.find({ where: { tenantId: this.tenantId }, order: { isPrimary: 'DESC', createdAt: 'ASC' } });
    const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
    return rows.map((d) => ({
      ...d,
      instructions: {
        type: 'TXT', name: '_newsportal.' + d.domain, value: d.verificationToken,
        records: this.domainProvisioning.dnsInstructions(d.domain, d.verificationToken),
        note: this.domainProvisioning.isPlatformSubdomain(d.domain)
          ? 'Platform subdomains are activated automatically.'
          : 'Point an A record to the server and add this TXT record before verification. SSL is issued automatically after verification.',
      },
      url: (this.config.value.NODE_ENV === 'production' ? 'https://' : 'http://') + d.domain,
      siteSlug: tenant?.slug,
    }));
  }

  async addDomain(rawDomain: string, alias = false) {
    const domain = assertSafeDomain(rawDomain);
    const labels = domain.split('.');
    const isPlatformSubdomain = this.domainProvisioning.isPlatformSubdomain(domain);
    if (RESERVED_SUBDOMAINS.includes(labels[0] as (typeof RESERVED_SUBDOMAINS)[number]) && !isPlatformSubdomain) throw new BadRequestException('That subdomain is reserved');
    if (domain === this.config.value.PLATFORM_HOST.toLowerCase()) throw new BadRequestException('That domain belongs to the platform');
    if (await this.domains.findOne({ where: { domain } })) throw new BadRequestException('This domain is already connected');
    if (isPlatformSubdomain) {
      const slug = this.domainProvisioning.platformSlug(domain);
      const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
      if (slug !== tenant?.slug) throw new BadRequestException('Platform subdomains must match your publication address');
    }
    const limits = await this.common.planLimits();
    const existing = await this.domains.find({ where: { tenantId: this.tenantId } });
    const customCount = existing.filter((row) => !this.domainProvisioning.isPlatformSubdomain(row.domain)).length;
    if (!isPlatformSubdomain && customCount >= Math.max(0, limits.customDomains)) throw new BadRequestException('Your plan allows ' + limits.customDomains + ' custom domains and aliases');
    const verificationToken = 'np-' + randomBytes(16).toString('hex');
    const record = await this.domains.save(this.domains.create({
      tenantId: this.tenantId, domain, kind: isPlatformSubdomain ? 'platform' : (alias ? 'alias' : 'custom'), isPrimary: false,
      status: 'pending_dns', sslStatus: 'none',
      verificationToken,
      dnsRecords: this.domainProvisioning.dnsInstructions(domain, verificationToken),
    }));
    await this.audit.record(alias ? 'domain.alias.add' : 'domain.add', 'domain', record.id, { domain });
    await this.domainProvisioning.log({ tenantId: this.tenantId, domainId: record.id, action: alias ? 'domain.alias.add' : 'domain.add', status: 'info', message: 'Domain added; ownership verification pending', actorId: this.context.currentUser().id ?? null });
    if (isPlatformSubdomain) {
      await this.domainProvisioning.verifyOwnership(record.id, this.context.currentUser().id ?? null);
      if (!existing.some((row) => row.isPrimary)) await this.makePrimary(record.id);
    }
    this.domainProvisioning.invalidateResolver();
    return this.listDomains();
  }

  async verifyDomain(id: string) {
    const record = await this.domains.findOne({ where: { id, tenantId: this.tenantId } });
    if (!record) throw new NotFoundException('Domain not found');
    return this.domainProvisioning.verifyOwnership(id, this.context.currentUser().id ?? null);
  }

  async makePrimary(id: string) {
    const record = await this.domains.findOne({ where: { id, tenantId: this.tenantId } });
    if (!record) throw new NotFoundException('Domain not found');
    if (!['verified', 'provisioning', 'ssl_active'].includes(record.status)) throw new BadRequestException('Verify the domain before making it primary');
    await this.domains.update({ tenantId: this.tenantId }, { isPrimary: false });
    record.isPrimary = true;
    await this.domains.save(record);
    const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
    if (tenant) { tenant.primaryDomain = record.domain; await this.tenants.save(tenant); }
    await this.domainProvisioning.log({ tenantId: this.tenantId, domainId: record.id, action: 'domain.primary', status: 'success', message: 'Primary domain updated', actorId: this.context.currentUser().id ?? null });
    await this.audit.record('domain.primary', 'domain', record.id, { domain: record.domain });
    await this.revalidate.tags(['settings', 'home']);
    return { ok: true, primaryDomain: record.domain };
  }

  async removeDomain(id: string) {
    const record = await this.domains.findOne({ where: { id, tenantId: this.tenantId } });
    if (!record) throw new NotFoundException('Domain not found');
    if (record.isPrimary) throw new BadRequestException('Choose another primary domain before removing this one');
    if (this.domainProvisioning.isPlatformSubdomain(record.domain)) throw new BadRequestException('The default platform subdomain cannot be removed');
    await this.domains.remove(record);
    await this.domainProvisioning.log({ tenantId: this.tenantId, domainId: null, action: 'domain.remove', status: 'success', message: 'Removed domain ' + record.domain, actorId: this.context.currentUser().id ?? null });
    await this.audit.record('domain.remove', 'domain', id, { domain: record.domain });
    return { ok: true };
  }

  async domainAsk(domain: string): Promise<{ ok: boolean; reason?: string }> {
    const result = await this.domainProvisioning.isAuthorizedForTls(domain);
    return { ok: result.allowed, reason: result.reason };
  }

  async updateSubscriptionPrice(priceInr: number) {
    const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    tenant.readerSubscriptionPrice = String(priceInr);
    await this.tenants.save(tenant);
    return { priceInr };
  }
}