import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import sharp from 'sharp';
import { STORAGE_SERVICE, type StorageService } from '../common/storage/storage.interface';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import {
  DomainProvisioningLog, Tenant, TenantDomain, TenantSubscription, User,
} from '../database/entities';
import { AuditService } from '../common/services/audit.service';
import { DomainProvisioningService } from '../common/services/domain-provisioning.service';
import { PlatformNotificationsService } from '../common/services/platform-notifications.service';
import { SubscriptionService } from './subscription.service';
import { ProvisioningService } from './provisioning.service';
import { onboardingBrandingSchema, onboardingStartSchema, subscriptionChangeSchema } from '@news/shared';
import { z } from 'zod';

const brandingSchema = onboardingBrandingSchema;
const languageStepSchema = z.object({
  publicLanguage: z.enum(['te', 'en']).optional(),
  contentLanguage: z.enum(['te', 'en']).optional(),
  theme: z.enum(['classic', 'modern', 'midnight']).optional(),
});
const domainStepSchema = z.object({
  mode: z.enum(['platform', 'custom']),
  domain: z.string().trim().max(253).optional().nullable(),
  alias: z.boolean().optional(),
});

@Injectable()
export class OnboardingService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly provisioning: ProvisioningService,
    private readonly subscriptions: SubscriptionService,
    private readonly domains: DomainProvisioningService,
    private readonly notifications: PlatformNotificationsService,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(TenantDomain) private readonly domainRepo: Repository<TenantDomain>,
    @InjectRepository(TenantSubscription) private readonly subscriptionRepo: Repository<TenantSubscription>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(DomainProvisioningLog) private readonly logs: Repository<DomainProvisioningLog>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  /** Uploads a tenant logo during onboarding to the shared media storage. */
  async uploadLogo(tenantId: string, file: Express.Multer.File | undefined, actorId: string | null) {
    await this.requireTenant(tenantId);
    if (!file) throw new BadRequestException('No file uploaded');
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) throw new BadRequestException('Use a JPEG, PNG, WebP or AVIF image');
    if (file.size > 8 * 1024 * 1024) throw new BadRequestException('Logo is too large (max 8 MB)');
    let output: Buffer;
    try {
      output = await sharp(file.buffer, { failOn: 'error', limitInputPixels: 40_000_000 }).rotate().resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true }).webp({ quality: 90 }).toBuffer();
    } catch { throw new BadRequestException('The uploaded file is not a valid image'); }
    const key = 'tenants/' + tenantId + '/branding/logo-' + Date.now() + '.webp';
    await this.storage.put(key, output, { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' });
    const tenant = await this.requireTenant(tenantId);
    tenant.branding = { ...(tenant.branding ?? {}), logoKey: key };
    await this.tenants.save(tenant);
    await this.audit.record('platform.onboarding.logo', 'tenant', tenantId, { logoKey: key, actorId });
    return { logoKey: key, url: this.storage.publicUrl(key) };
  }

  async start(body: unknown, actorId: string | null) {
    const input = onboardingStartSchema.parse(body);
    const result = await this.provisioning.provision({
      slug: input.slug,
      name: input.organization,
      adminName: input.adminName,
      adminEmail: input.adminEmail,
      password: input.password,
      language: input.publicLanguage,
      publicLanguage: input.publicLanguage,
      contentLanguage: input.contentLanguage,
      theme: input.theme,
      planCode: input.planCode,
      interval: input.interval,
      business: {
        legalName: input.legalName ?? input.organization,
        phone: input.phone ?? null,
        address: input.address ?? null,
        gstin: input.gstin ?? null,
        region: input.region,
      },
      onboarding: true,
    }, actorId);
    await this.tenants.update(result.tenant.id, { onboardingStep: 2 });
    let domainRow: TenantDomain | null = null;
    if (input.domainMode === 'custom' && input.customDomain) {
      const custom = await this.addCustomDomain(result.tenant.id, input.customDomain, false, actorId);
      domainRow = custom;
    }
    await this.audit.record('platform.onboarding.start', 'tenant', result.tenant.id, { slug: input.slug, actorId });
    return { tenantId: result.tenant.id, admin: result.admin, defaultDomain: result.defaultDomain, plan: result.plan, customDomain: domainRow };
  }

  private async addCustomDomain(tenantId: string, rawDomain: string, alias: boolean, actorId: string | null): Promise<TenantDomain> {
    const domain = await this.domains.safeDomainOrThrow(rawDomain);
    const tenant = await this.tenants.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    if (domain === 'platform.localtest.me') throw new BadRequestException('That domain belongs to the platform');
    const existing = await this.domainRepo.findOne({ where: { domain } });
    if (existing) throw new BadRequestException('This domain is already assigned to a publication');
    if (domain === tenant.primaryDomain) throw new BadRequestException('That is already the primary domain');
    const record = await this.domainRepo.save(this.domainRepo.create({
      tenantId, domain, kind: 'custom', isPrimary: false, status: 'pending_dns',
      verificationToken: 'np-' + randomBytes(16).toString('hex'),
    }));
    await this.domains.log({ tenantId, domainId: record.id, action: alias ? 'domain.alias.add' : 'domain.add', status: 'info', message: 'Custom domain added; waiting for DNS verification', actorId });
    await this.bumpStep(tenantId, 4);
    return record;
  }

  private async bumpStep(tenantId: string, step: number) {
    const tenant = await this.tenants.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    if (tenant.onboardingStep < step) { tenant.onboardingStep = step; await this.tenants.save(tenant); }
  }

  private async requireTenant(tenantId: string): Promise<Tenant> {
    const tenant = await this.tenants.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  async status(tenantId: string) {
    const tenant = await this.requireTenant(tenantId);
    const [admin, domains, subscription, logs] = await Promise.all([
      this.users.findOne({ where: { tenantId, role: 'tenant_admin' }, order: { createdAt: 'ASC' } }),
      this.domainRepo.find({ where: { tenantId }, order: { isPrimary: 'DESC', createdAt: 'ASC' } }),
      this.subscriptionRepo.findOne({ where: { tenantId }, order: { createdAt: 'DESC' } }),
      this.logs.find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 30 }),
    ]);
    const verified = domains.some((d) => ['verified', 'provisioning', 'ssl_active'].includes(d.status));
    const provisioned = domains.some((d) => d.status === 'ssl_active');
    const steps = [
      { step: 1, key: 'business', label: 'Newspaper name and business details', done: Boolean(tenant.name && tenant.business) },
      { step: 2, key: 'owner', label: 'Tenant owner account', done: Boolean(admin) },
      { step: 3, key: 'plan', label: 'Subscription plan', done: Boolean(tenant.planId) },
      { step: 4, key: 'domain', label: 'New domain or existing domain', done: domains.length > 0 },
      { step: 5, key: 'branding', label: 'Logo and branding', done: Boolean(tenant.branding && Object.keys(tenant.branding).length > 0) && (tenant.onboardingStep >= 5 || Boolean(tenant.onboardingCompleted)) },
      { step: 6, key: 'language', label: 'Public website default language', done: Boolean(tenant.publicLanguage) && tenant.onboardingStep >= 6 },
      { step: 7, key: 'theme', label: 'Website theme', done: Boolean((tenant.branding as Record<string, unknown> | null)?.theme) && tenant.onboardingStep >= 7 },
      { step: 8, key: 'verify', label: 'Verify DNS and domain ownership', done: verified },
      { step: 9, key: 'provision', label: 'Provision hosting and SSL', done: provisioned },
      { step: 10, key: 'activate', label: 'Activate the newspaper website', done: Boolean(tenant.onboardingCompleted) && tenant.status === 'active' },
    ];
    return {
      tenant: {
        id: tenant.id, slug: tenant.slug, name: tenant.name, status: tenant.status, planCode: tenant.planCode,
        planInterval: tenant.planInterval, primaryDomain: tenant.primaryDomain, publicLanguage: tenant.publicLanguage,
        contentLanguage: tenant.contentLanguage, dashboardLanguage: tenant.dashboardLanguage, onboardingStep: tenant.onboardingStep,
        onboardingCompleted: tenant.onboardingCompleted, business: tenant.business, branding: tenant.branding, settings: tenant.settings,
      },
      admin: admin ? { id: admin.id, name: admin.name, email: admin.email } : null,
      subscription,
      domains: domains.map((d) => ({
        ...d,
        instructions: { records: this.domains.dnsInstructions(d.domain, d.verificationToken) },
      })),
      logs,
      steps,
      currentStep: tenant.onboardingCompleted ? 10 : Math.min(10, Math.max(1, tenant.onboardingStep || 1)),
    };
  }

  async setPlan(tenantId: string, body: unknown, actorId: string | null) {
    await this.requireTenant(tenantId);
    const data = subscriptionChangeSchema.parse({ ...(body as Record<string, unknown>), startTrial: (body as Record<string, unknown>)?.startTrial ?? true });
    const result = await this.subscriptions.changePlan(tenantId, data, actorId, { onboarding: true });
    await this.bumpStep(tenantId, 3);
    return result;
  }

  async setDomain(tenantId: string, body: unknown, actorId: string | null) {
    const tenant = await this.requireTenant(tenantId);
    const data = domainStepSchema.parse(body);
    if (data.mode === 'platform') {
      const platformDomain = tenant.slug + '.' + (process.env.PLATFORM_DOMAIN ?? 'localtest.me');
      let record = await this.domainRepo.findOne({ where: { domain: platformDomain, tenantId } });
      if (!record) record = await this.domainRepo.save(this.domainRepo.create({ tenantId, domain: platformDomain, kind: 'platform', isPrimary: !tenant.primaryDomain, status: 'pending_dns', verificationToken: 'np-' + randomBytes(16).toString('hex') }));
      await this.bumpStep(tenantId, 4);
      return { domain: record, instructions: { records: this.domains.dnsInstructions(record.domain, record.verificationToken) } };
    }
    if (!data.domain) throw new BadRequestException('Enter the domain to connect');
    const record = await this.addCustomDomain(tenantId, data.domain, Boolean(data.alias), actorId);
    return { domain: record, instructions: { records: this.domains.dnsInstructions(record.domain, record.verificationToken) } };
  }

  async setBranding(tenantId: string, body: unknown, actorId: string | null) {
    const tenant = await this.requireTenant(tenantId);
    const data = brandingSchema.parse(body);
    const branding = { ...(tenant.branding ?? {}) } as Record<string, unknown>;
    if (data.logoKey !== undefined) branding.logoKey = data.logoKey;
    if (data.primaryColor) { branding.primaryColor = data.primaryColor; }
    if (data.accentColor) { branding.accentColor = data.accentColor; }
    if (data.pwaShortName !== undefined) branding.pwaShortName = data.pwaShortName;
    tenant.branding = branding;
    const settings = { ...(tenant.settings ?? {}) } as Record<string, unknown>;
    if (data.siteName) { settings.siteNameTe = data.siteName; settings.siteNameEn = data.siteName; tenant.name = data.siteName.slice(0, 140); }
    if (data.tagline !== undefined) settings.taglineTe = data.tagline;
    if (data.primaryColor) settings.primaryColor = data.primaryColor;
    if (data.accentColor) settings.accentColor = data.accentColor;
    tenant.settings = settings;
    await this.tenants.save(tenant);
    await this.bumpStep(tenantId, 5);
    await this.audit.record('platform.onboarding.branding', 'tenant', tenantId, { actorId });
    return { branding: tenant.branding, settings: tenant.settings };
  }

  async setLanguage(tenantId: string, body: unknown, actorId: string | null) {
    const tenant = await this.requireTenant(tenantId);
    const data = languageStepSchema.parse(body);
    if (data.publicLanguage) {
      tenant.publicLanguage = data.publicLanguage;
      tenant.settings = { ...(tenant.settings ?? {}), language: data.publicLanguage, publicLanguage: data.publicLanguage };
    }
    if (data.contentLanguage) {
      tenant.contentLanguage = data.contentLanguage;
      tenant.settings = { ...(tenant.settings ?? {}), contentLanguage: data.contentLanguage };
    }
    // Tenant dashboard default is always English for new tenants, independent
    // of the public website language.
    tenant.dashboardLanguage = 'en';
    tenant.settings = { ...(tenant.settings ?? {}), dashboardLanguage: 'en' };
    if (data.theme) {
      tenant.branding = { ...(tenant.branding ?? {}), theme: data.theme };
      tenant.settings = { ...(tenant.settings ?? {}), theme: data.theme };
    }
    await this.tenants.save(tenant);
    await this.bumpStep(tenantId, data.theme ? 7 : 6);
    await this.audit.record('platform.onboarding.language', 'tenant', tenantId, { publicLanguage: tenant.publicLanguage, contentLanguage: tenant.contentLanguage, actorId });
    return { publicLanguage: tenant.publicLanguage, contentLanguage: tenant.contentLanguage, dashboardLanguage: tenant.dashboardLanguage, theme: (tenant.branding as Record<string, unknown>)?.theme ?? null };
  }

  async verifyDomain(tenantId: string, domainId: string, actorId: string | null) {
    const record = await this.domainRepo.findOne({ where: { id: domainId, tenantId } });
    if (!record) throw new NotFoundException('Domain not found');
    const result = await this.domains.verifyOwnership(domainId, actorId);
    await this.bumpStep(tenantId, 8);
    return { ...result, domain: await this.domainRepo.findOne({ where: { id: domainId } }) };
  }

  async provision(tenantId: string, domainId: string, actorId: string | null) {
    const record = await this.domainRepo.findOne({ where: { id: domainId, tenantId } });
    if (!record) throw new NotFoundException('Domain not found');
    const domain = await this.domains.provisionDomain(domainId, actorId, { retry: true });
    if (domain.status === 'ssl_active') await this.bumpStep(tenantId, 9);
    return { domain, logs: await this.domains.listLogs({ tenantId, domainId, limit: 20 }) };
  }

  async activate(tenantId: string, actorId: string | null) {
    const tenant = await this.requireTenant(tenantId);
    const domains = await this.domainRepo.find({ where: { tenantId }, order: { isPrimary: 'DESC', createdAt: 'ASC' } });
    const ready = domains.find((d) => d.status === 'ssl_active') ?? domains.find((d) => ['verified', 'provisioning'].includes(d.status));
    if (!ready) throw new BadRequestException('Verify the domain and provision hosting and SSL before activating');
    let primary = domains.find((d) => d.isPrimary);
    if (!primary) {
      await this.domainRepo.update({ tenantId }, { isPrimary: false });
      ready.isPrimary = true;
      await this.domainRepo.save(ready);
      primary = ready;
    }
    tenant.primaryDomain = primary.domain;
    tenant.status = 'active';
    tenant.onboardingCompleted = true;
    tenant.onboardingStep = 10;
    tenant.suspendedAt = null;
    tenant.suspensionReason = null;
    if (!tenant.settings || (tenant.settings as Record<string, unknown>).language === undefined) {
      const publicLanguage = tenant.publicLanguage || 'te';
      tenant.settings = { ...(tenant.settings ?? {}), language: publicLanguage, publicLanguage, contentLanguage: tenant.contentLanguage || publicLanguage, dashboardLanguage: 'en' };
    } else {
      tenant.settings = { ...(tenant.settings ?? {}), dashboardLanguage: 'en' };
    }
    await this.tenants.save(tenant);
    const subscription = await this.subscriptionRepo.findOne({ where: { tenantId }, order: { createdAt: 'DESC' } });
    if (subscription && ['trialing', 'past_due'].includes(subscription.status)) {
      subscription.currentPeriodStart = subscription.currentPeriodStart ?? new Date();
      subscription.currentPeriodEnd = subscription.currentPeriodEnd && subscription.currentPeriodEnd > new Date() ? subscription.currentPeriodEnd : new Date(Date.now() + 14 * 86400000);
      await this.subscriptionRepo.save(subscription);
    }
    await this.audit.record('platform.onboarding.activate', 'tenant', tenantId, { domain: primary.domain, actorId });
    await this.notifications.create({
      type: 'tenant.activated', severity: 'success', tenantId,
      title: 'Newspaper activated: ' + tenant.name,
      message: tenant.name + ' is live at https://' + primary.domain + ' with an English dashboard default.',
      metadata: { domain: primary.domain, actorId },
    });
    return { ok: true, url: 'https://' + primary.domain, tenant: { id: tenant.id, status: tenant.status, primaryDomain: tenant.primaryDomain, dashboardLanguage: tenant.dashboardLanguage, publicLanguage: tenant.publicLanguage } };
  }
}
