import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as argon2 from 'argon2';
import {
  CATEGORY_SEEDS, DISTRICT_SEEDS, PLAN_SEEDS, RESERVED_SUBDOMAINS, type PlanCode,
} from '@news/shared';
import {
  Category, District, HomepageBlock, Menu, Plan, StaticPage, Tenant, TenantDomain,
  TenantSubscription, User,
} from '../database/entities';
import { AppConfigService } from '../config/app-config.service';
import { AuditService } from '../common/services/audit.service';
import { CryptoService } from '../common/services/crypto.service';

interface ProvisionInput {
  slug: string;
  name: string;
  adminName: string;
  adminEmail: string;
  password: string;
  language?: 'te' | 'en';
  publicLanguage?: 'te' | 'en';
  contentLanguage?: 'te' | 'en';
  theme?: string;
  template?: string;
  planCode?: PlanCode;
  interval?: 'monthly' | 'yearly';
  business?: Record<string, unknown>;
  onboarding?: boolean;
}

@Injectable()
export class ProvisioningService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly crypto: CryptoService,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(TenantDomain) private readonly domains: Repository<TenantDomain>,
    @Inject('MAIL_SERVICE') private readonly mail: { send: (m: { to: string; subject: string; text: string; html?: string }) => Promise<unknown> },
  ) {}

  async ensurePlans(): Promise<Plan[]> {
    const result: Plan[] = [];
    for (const seed of PLAN_SEEDS) {
      let plan = await this.plans.findOne({ where: { code: seed.code } });
      if (!plan) plan = await this.plans.save(this.plans.create({ ...seed, features: [...seed.features], isActive: true }));
      result.push(plan);
    }
    return result;
  }

  async provision(input: ProvisionInput, actorId: string | null = null) {
    const slug = input.slug.toLowerCase().trim();
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(slug) || slug.length < 3) throw new BadRequestException('Choose a valid publication slug (3-50 lowercase letters, numbers or hyphens)');
    if ((RESERVED_SUBDOMAINS as readonly string[]).includes(slug)) throw new BadRequestException('That publication address is reserved');
    if (await this.tenants.findOne({ where: { slug } })) throw new ConflictException('That publication address is already taken');
    if (await this.users.findOne({ where: { email: input.adminEmail.toLowerCase() } })) throw new ConflictException('An account with this email already exists');
    const plans = await this.ensurePlans();
    const plan = plans.find((p) => p.code === (input.planCode ?? 'free'));
    if (!plan) throw new NotFoundException('Plan not found');
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const publicLanguage = input.publicLanguage ?? input.language ?? 'te';
    const contentLanguage = input.contentLanguage ?? publicLanguage;
    const onboarding = Boolean(input.onboarding);
    const platformSubdomain = slug + '.' + this.config.value.PLATFORM_DOMAIN;
    const data = await this.dataSource.transaction(async (manager) => {
      const tenant = await manager.save(manager.create(Tenant, {
        slug, name: input.name.trim().slice(0, 140), primaryDomain: platformSubdomain, status: onboarding ? 'onboarding' : 'trial',
        planId: plan.id, planCode: plan.code, planInterval: input.interval ?? 'monthly',
        publicLanguage, contentLanguage, dashboardLanguage: 'en',
        trialEndsAt: new Date(Date.now() + plan.trialDays * 24 * 3600 * 1000),
        business: input.business ?? null,
        onboardingStep: onboarding ? 2 : 10, onboardingCompleted: !onboarding,
        settings: {
          siteNameTe: input.name, siteNameEn: input.name, language: publicLanguage, publicLanguage,
          contentLanguage, dashboardLanguage: 'en', theme: input.theme ?? 'classic',
          primaryColor: '#b91c1c', accentColor: '#f59e0b', timezone: 'Asia/Kolkata', commentsEnabled: true,
          breakingExpiryHours: 6, epaperFreeDays: 3, analyticsGaId: null,
        },
        branding: { theme: input.theme ?? 'classic', primaryColor: '#b91c1c', accentColor: '#f59e0b' },
        storageUsedBytes: 0, bandwidthUsedBytes: 0, readerSubscriptionPrice: '0',
      }));
      const admin = await manager.save(manager.create(User, {
        tenantId: tenant.id, name: input.adminName.trim().slice(0, 100), email: input.adminEmail.toLowerCase(),
        passwordHash, role: 'tenant_admin', isActive: true,
        preferences: { dashboardLanguage: 'en' },
      }));
      const categories: Category[] = [];
      for (const seed of CATEGORY_SEEDS) {
        categories.push(await manager.save(manager.create(Category, {
          tenantId: tenant.id, slug: seed.slug, nameTe: seed.te, nameEn: seed.en, color: seed.color, sortOrder: seed.sortOrder, isActive: true, showInMenu: true,
        })));
      }
      let districtOrder = 0;
      for (const seed of DISTRICT_SEEDS) {
        districtOrder += 1;
        await manager.save(manager.create(District, { tenantId: tenant.id, name: seed.name, slug: seed.slug, state: seed.state, sortOrder: districtOrder, isActive: true }));
      }
      const nav = categories.filter((c) => !['photo-gallery', 'videos', 'web-stories', 'podcasts', 'horoscope'].includes(c.slug)).map((c, index) => ({
        labelTe: c.nameTe, labelEn: c.nameEn, url: '/category/' + c.slug, children: [], sortOrder: index, isActive: true,
      }));
      await manager.save(manager.create(Menu, { tenantId: tenant.id, name: 'Main navigation', location: 'header', items: nav, isActive: true }));
      const politics = categories.find((c) => c.slug === 'politics');
      const cinema = categories.find((c) => c.slug === 'cinema');
      const blockDefs = [
        { type: 'hero', titleTe: 'ముఖ్యాంశాలు', titleEn: 'Top Stories', sortOrder: 0, categoryId: null },
        { type: 'latest', titleTe: 'తాజా వార్తలు', titleEn: 'Latest News', sortOrder: 1, categoryId: null },
        { type: 'category', titleTe: 'రాజకీయం', titleEn: 'Politics', sortOrder: 2, categoryId: politics?.id ?? null },
        { type: 'popular', titleTe: 'అత్యధికంగా చదివినవి', titleEn: 'Most Read', sortOrder: 3, categoryId: null },
        { type: 'category', titleTe: 'సినిమా', titleEn: 'Cinema', sortOrder: 4, categoryId: cinema?.id ?? null },
        { type: 'photos', titleTe: 'ఫోటోలు', titleEn: 'Photos', sortOrder: 5, categoryId: null },
        { type: 'videos', titleTe: 'వీడియోలు', titleEn: 'Videos', sortOrder: 6, categoryId: null },
      ];
      for (const block of blockDefs) {
        await manager.save(manager.create(HomepageBlock, { tenantId: tenant.id, ...block, isActive: true, config: {} }));
      }
      const pages = [
        { slug: 'about', titleTe: 'మా గురించి', titleEn: 'About us', bodyTe: '<p>' + input.name + ' స్వతంత్ర వార్తా సంస్థ. నిజాయితీ, నిష్పక్షపాతం మరియు స్థానిక సమాచారానికి ప్రాధాన్యం ఇస్తాము.</p>' },
        { slug: 'contact', titleTe: 'సంప్రదించండి', titleEn: 'Contact', bodyTe: '<p>వార్తల సూచనలు, ప్రకటనల విచారణల కోసం మా సంపాదకీయ బృందానికి రాయండి.</p>' },
        { slug: 'privacy', titleTe: 'గోప్యతా విధానం', titleEn: 'Privacy policy', bodyTe: '<p>మేము సేకరించే సమాచారం, కుకీలు మరియు మీ హక్కుల గురించిన వివరాలు ఇక్కడ ఉంటాయి.</p>' },
        { slug: 'terms', titleTe: 'నిబంధనలు', titleEn: 'Terms', bodyTe: '<p>ఈ వెబ్‌సైట్‌ను ఉపయోగించడం ద్వారా మీరు మా వినియోగ నిబంధనలకు అంగీకరిస్తారు.</p>' },
      ];
      for (const page of pages) {
        await manager.save(manager.create(StaticPage, { tenantId: tenant.id, ...page, isPublished: true }));
      }
      const domain = platformSubdomain;
      const certExpiry = new Date(Date.now() + 90 * 86400000);
      await manager.save(manager.create(TenantDomain, {
        tenantId: tenant.id, domain, kind: 'platform', isPrimary: true, status: 'ssl_active', sslStatus: 'issued',
        verificationToken: 'np-' + this.crypto.randomToken(16), lastCheckedAt: new Date(), dnsLastVerifiedAt: new Date(),
        sslIssuedAt: new Date(), sslExpiresAt: certExpiry, activatedAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 86400000),
      }));
      await manager.save(manager.create(TenantSubscription, {
        tenantId: tenant.id, planCode: plan.code, interval: input.interval ?? 'monthly', provider: 'manual', status: 'trialing',
        amount: 0, trialEndsAt: tenant.trialEndsAt, currentPeriodStart: new Date(), currentPeriodEnd: tenant.trialEndsAt,
        metadata: { source: actorId ? 'super_admin' : 'self_serve', onboarding },
      }));
      return { tenant, admin };
    });
    await this.mail.send({
      to: data.admin.email,
      subject: 'Your publication is ready',
      text: 'Welcome to ' + input.name + '. Your newsroom is at https://' + platformSubdomain + '. Sign in with ' + data.admin.email + ' and the password you chose. The newsroom dashboard opens in English; you can switch it to Telugu from the header.',
    });
    await this.audit.record('tenant.provision', 'tenant', data.tenant.id, { slug, plan: plan.code, actorId, onboarding });
    return { tenant: data.tenant, admin: { id: data.admin.id, name: data.admin.name, email: data.admin.email }, plan, url: 'https://' + platformSubdomain, defaultDomain: platformSubdomain };
  }

  async trialDaysRemaining(tenant: Tenant): Promise<number> {
    if (!tenant.trialEndsAt) return 0;
    return Math.max(0, Math.ceil((tenant.trialEndsAt.getTime() - Date.now()) / (24 * 3600 * 1000)));
  }
}