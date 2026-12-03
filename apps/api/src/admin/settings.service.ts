import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as dns from 'node:dns/promises';
import { randomBytes } from 'node:crypto';
import { brandingSchema, settingsSchema, RESERVED_SUBDOMAINS } from '@news/shared';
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
        note: d.domain.endsWith('.' + this.config.value.PLATFORM_DOMAIN)
          ? 'Platform subdomains are activated automatically.'
          : 'Point an A record to your server and add this TXT record before verification.',
      },
      url: (this.config.value.NODE_ENV === 'production' ? 'https://' : 'http://') + d.domain,
      siteSlug: tenant?.slug,
    }));
  }

  async addDomain(rawDomain: string) {
    const domain = rawDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '');
    if (!/^(?!-)(?:[a-z0-9-]{1,63}\.)+[a-z]{2,}$/.test(domain)) throw new BadRequestException('Enter a valid domain, for example news.example.com');
    const labels = domain.split('.');
    if (RESERVED_SUBDOMAINS.includes(labels[0] as (typeof RESERVED_SUBDOMAINS)[number]) && !domain.endsWith('.' + this.config.value.PLATFORM_DOMAIN)) throw new BadRequestException('That subdomain is reserved');
    if (domain === this.config.value.PLATFORM_HOST) throw new BadRequestException('That domain belongs to the platform');
    if (await this.domains.findOne({ where: { domain } })) throw new BadRequestException('This domain is already connected');
    const limits = await this.common.planLimits();
    const count = await this.domains.count({ where: { tenantId: this.tenantId } });
    const isPlatformSubdomain = domain.endsWith('.' + this.config.value.PLATFORM_DOMAIN);
    if (!isPlatformSubdomain && count >= Math.max(1, limits.customDomains)) throw new BadRequestException('Your plan allows ' + limits.customDomains + ' custom domains');
    const record = await this.domains.save(this.domains.create({
      tenantId: this.tenantId, domain, isPrimary: false,
      status: isPlatformSubdomain ? 'verified' : 'pending_dns',
      verificationToken: 'np-' + randomBytes(16).toString('hex'),
    }));
    await this.audit.record('domain.add', 'domain', record.id, { domain });
    if (isPlatformSubdomain) await this.makePrimary(record.id);
    return this.listDomains();
  }

  async verifyDomain(id: string) {
    const record = await this.domains.findOne({ where: { id, tenantId: this.tenantId } });
    if (!record) throw new NotFoundException('Domain not found');
    if (record.domain.endsWith('.' + this.config.value.PLATFORM_DOMAIN)) {
      record.status = 'verified'; record.lastCheckedAt = new Date(); record.failureReason = null;
      await this.domains.save(record);
      return { status: record.status, message: 'Platform subdomain is active.' };
    }
    try {
      const txt = await dns.resolveTxt('_newsportal.' + record.domain);
      const flat = txt.map((parts) => parts.join(''));
      record.lastCheckedAt = new Date();
      if (!flat.includes(record.verificationToken)) {
        record.status = 'failed'; record.failureReason = 'TXT record does not match the verification token';
        await this.domains.save(record);
        return { status: record.status, message: 'TXT record found but the token does not match.', instructions: { name: '_newsportal.' + record.domain, value: record.verificationToken } };
      }
      record.status = 'verified'; record.failureReason = null;
      await this.domains.save(record);
      await this.audit.record('domain.verify', 'domain', record.id, { domain: record.domain });
      return { status: record.status, message: 'Domain verified. TLS will be issued on first visit.' };
    } catch (error) {
      record.status = 'failed'; record.lastCheckedAt = new Date(); record.failureReason = (error as Error).message;
      await this.domains.save(record);
      return { status: record.status, message: 'DNS TXT record not found yet. DNS can take up to 24 hours to propagate.', instructions: { name: '_newsportal.' + record.domain, value: record.verificationToken } };
    }
  }

  async makePrimary(id: string) {
    const record = await this.domains.findOne({ where: { id, tenantId: this.tenantId } });
    if (!record) throw new NotFoundException('Domain not found');
    if (record.status !== 'verified' && record.status !== 'ssl_active') throw new BadRequestException('Verify the domain before making it primary');
    await this.domains.update({ tenantId: this.tenantId }, { isPrimary: false });
    record.isPrimary = true;
    await this.domains.save(record);
    const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
    if (tenant) { tenant.primaryDomain = record.domain; await this.tenants.save(tenant); }
    await this.revalidate.tags(['settings', 'home']);
    return { ok: true, primaryDomain: record.domain };
  }

  async removeDomain(id: string) {
    const record = await this.domains.findOne({ where: { id, tenantId: this.tenantId } });
    if (!record) throw new NotFoundException('Domain not found');
    if (record.isPrimary) throw new BadRequestException('Choose another primary domain before removing this one');
    await this.domains.remove(record);
    await this.audit.record('domain.remove', 'domain', id, { domain: record.domain });
    return { ok: true };
  }

  async domainAsk(domain: string): Promise<{ ok: boolean; tenantId?: string }> {
    const clean = domain.toLowerCase().split(':')[0];
    const record = await this.domains.findOne({ where: { domain: clean } });
    if (record && ['verified', 'ssl_active'].includes(record.status)) return { ok: true, tenantId: record.tenantId };
    if (clean.endsWith('.' + this.config.value.PLATFORM_DOMAIN)) {
      const slug = clean.slice(0, -(this.config.value.PLATFORM_DOMAIN.length + 1));
      const tenant = await this.tenants.findOne({ where: { slug } });
      if (tenant) return { ok: true, tenantId: tenant.id };
    }
    return { ok: false };
  }

  async updateSubscriptionPrice(priceInr: number) {
    const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    tenant.readerSubscriptionPrice = String(priceInr);
    await this.tenants.save(tenant);
    return { priceInr };
  }
}