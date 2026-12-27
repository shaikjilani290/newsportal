import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { DataSource, Repository } from 'typeorm';
import { platformSettingsSchema, tenantSignupSchema } from '@news/shared';
import { randomUUID, randomBytes } from 'node:crypto';
import * as os from 'node:os';
import * as fs from 'node:fs';
import {
  AuditLog, DomainProvisioningLog, ImpersonationToken, Job, Plan, PlatformInvoice, PlatformNotification,
  PlatformPayment, PlatformSetting, Tenant, TenantDomain, TenantSubscription, User,
} from '../database/entities';
import { AppConfigService } from '../config/app-config.service';
import { AuditService } from '../common/services/audit.service';
import { CryptoService } from '../common/services/crypto.service';
import { TenantContextService } from '../common/context/tenant-context';
import { TenantResolverService } from '../common/tenant/tenant-resolver.service';
import { DomainProvisioningService } from '../common/services/domain-provisioning.service';
import { PlatformNotificationsService } from '../common/services/platform-notifications.service';
import { ProvisioningService } from './provisioning.service';
import { SubscriptionService } from './subscription.service';
import { JOB_QUEUE, type JobQueue } from '../common/queue/queue.interface';
import { assertSafeDomain } from '../common/utils/domain';

const DEFAULT_PLATFORM_SETTINGS: Record<string, unknown> = {
  superAdminLanguage: 'en',
  defaultDashboardLanguage: 'en',
  defaultPublicLanguage: 'te',
  defaultContentLanguage: 'te',
  supportEmail: 'support@example.com',
  domainAutoRenew: true,
  invoicePrefix: 'NP',
  gstPercent: 18,
  sslRenewBeforeDays: 30,
};

@Injectable()
export class SuperadminService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly crypto: CryptoService,
    private readonly context: TenantContextService,
    private readonly resolver: TenantResolverService,
    private readonly provisioning: ProvisioningService,
    private readonly subscriptions: SubscriptionService,
    private readonly domainProvisioning: DomainProvisioningService,
    private readonly notifications: PlatformNotificationsService,
    private readonly jwt: JwtService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(TenantDomain) private readonly domains: Repository<TenantDomain>,
    @InjectRepository(TenantSubscription) private readonly subscriptionRepo: Repository<TenantSubscription>,
    @InjectRepository(ImpersonationToken) private readonly impersonations: Repository<ImpersonationToken>,
    @InjectRepository(Job) private readonly jobRepo: Repository<Job>,
    @InjectRepository(AuditLog) private readonly auditLogs: Repository<AuditLog>,
    @InjectRepository(PlatformSetting) private readonly settingsRepo: Repository<PlatformSetting>,
    @InjectRepository(PlatformInvoice) private readonly invoiceRepo: Repository<PlatformInvoice>,
    @InjectRepository(PlatformPayment) private readonly paymentRepo: Repository<PlatformPayment>,
    @InjectRepository(DomainProvisioningLog) private readonly provisioningLogRepo: Repository<DomainProvisioningLog>,
    @InjectRepository(PlatformNotification) private readonly notificationRepo: Repository<PlatformNotification>,
  ) {}

  private get actorId(): string | null { return this.context.currentUser()?.id ?? null; }

  // ---------------------------------------------------------------------------
  // Monitoring / overview
  // ---------------------------------------------------------------------------

  private hostingMetrics() {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    let diskTotal = 0;
    let diskFree = 0;
    try {
      const stats = fs.statfsSync(process.cwd());
      diskTotal = Number(stats.blocks) * Number(stats.bsize);
      diskFree = Number(stats.bavail) * Number(stats.bsize);
    } catch { /* statfs unavailable on this platform */ }
    return {
      hostname: os.hostname(),
      platform: os.platform(),
      release: os.release(),
      node: process.version,
      cpuCount: os.cpus().length,
      load1: Number(os.loadavg()[0].toFixed(2)),
      load5: Number(os.loadavg()[1].toFixed(2)),
      load15: Number(os.loadavg()[2].toFixed(2)),
      memTotalBytes: totalMem,
      memUsedBytes: totalMem - freeMem,
      memFreeBytes: freeMem,
      diskTotalBytes: diskTotal,
      diskFreeBytes: diskFree,
      diskUsedBytes: Math.max(0, diskTotal - diskFree),
      uptimeSeconds: Math.floor(os.uptime()),
      processUptimeSeconds: Math.floor(process.uptime()),
    };
  }

  async overview() {
    const [tenantRows, subRows, expiringSubs, domainRows, storageRows, payments, recentAudit, unreadNotifications, latestNotifications, failedProvisioning, failedJobs, queue, userRows, articleRows] = await Promise.all([
      this.dataSource.query("SELECT COUNT(*) total, COALESCE(SUM(status = 'active'),0) active, COALESCE(SUM(status = 'trial'),0) trial, COALESCE(SUM(status = 'onboarding'),0) onboarding, COALESCE(SUM(status = 'past_due'),0) pastDue, COALESCE(SUM(status = 'suspended'),0) suspended FROM tenants WHERE deleted_at IS NULL"),
      this.dataSource.query("SELECT COALESCE(SUM(status = 'active'),0) active, COALESCE(SUM(status = 'trialing'),0) trialing, COALESCE(SUM(status = 'past_due'),0) pastDue, COALESCE(SUM(status = 'suspended'),0) suspended, COALESCE(SUM(CASE WHEN status IN ('active','past_due') THEN CASE WHEN `interval` = 'yearly' THEN ROUND(amount / 12) ELSE amount END ELSE 0 END),0) mrr, COALESCE(SUM(CASE WHEN status IN ('active','past_due') THEN CASE WHEN `interval` = 'yearly' THEN amount ELSE amount * 12 END ELSE 0 END),0) arr FROM tenant_subscriptions"),
      this.dataSource.query("SELECT COUNT(DISTINCT tenant_id) c FROM tenant_subscriptions WHERE status IN ('active','trialing') AND current_period_end IS NOT NULL AND current_period_end >= UTC_TIMESTAMP() AND current_period_end <= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY)"),
      this.dataSource.query("SELECT COUNT(*) total, COALESCE(SUM(status IN ('verified','provisioning','ssl_active')),0) active, COALESCE(SUM(status = 'ssl_active'),0) sslActive, COALESCE(SUM(status = 'pending_dns'),0) pendingDns, COALESCE(SUM(status = 'provisioning'),0) provisioning, COALESCE(SUM(status = 'failed'),0) failed, COALESCE(SUM(status = 'suspended'),0) suspended, COALESCE(SUM(status = 'expired'),0) expired, COALESCE(SUM(expires_at IS NOT NULL AND expires_at >= UTC_TIMESTAMP() AND expires_at <= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY)),0) expiringSoon, COALESCE(SUM(ssl_status = 'issued'),0) sslIssued, COALESCE(SUM(ssl_status = 'pending'),0) sslPending, COALESCE(SUM(ssl_status = 'failed'),0) sslFailed, COALESCE(SUM(ssl_expires_at IS NOT NULL AND ssl_expires_at >= UTC_TIMESTAMP() AND ssl_expires_at <= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY)),0) sslExpiringSoon FROM domains"),
      this.dataSource.query('SELECT t.id, t.name, t.slug, t.plan_code planCode, t.storage_used_bytes storageUsedBytes, t.extra_storage_gb extraStorageGb, COALESCE(p.storage_gb, 0) planStorageGb FROM tenants t LEFT JOIN plans p ON p.code = t.plan_code WHERE t.deleted_at IS NULL ORDER BY t.storage_used_bytes DESC'),
      this.dataSource.query('SELECT p.id, p.tenant_id tenantId, t.name tenantName, p.amount, p.currency, p.status, p.provider, p.created_at createdAt, i.number invoiceNumber FROM platform_payments p JOIN tenants t ON t.id = p.tenant_id LEFT JOIN platform_invoices i ON i.id = p.invoice_id ORDER BY p.created_at DESC LIMIT 8'),
      this.auditLogs.find({ order: { createdAt: 'DESC' }, take: 8 }),
      this.notificationRepo.count({ where: { readAt: null as never } }),
      this.notificationRepo.find({ order: { createdAt: 'DESC' }, take: 5 }),
      this.provisioningLogRepo.count({ where: { status: 'failed' } }),
      this.jobRepo.count({ where: { status: 'failed' } }),
      this.queue.stats(),
      this.dataSource.query("SELECT COUNT(*) total, COALESCE(SUM(role = 'reader'),0) readers, COALESCE(SUM(role != 'reader'),0) staff FROM users"),
      this.dataSource.query("SELECT COUNT(*) total, COALESCE(SUM(status = 'published'),0) published FROM articles"),
    ]);

    const t = tenantRows[0] ?? {};
    const s = subRows[0] ?? {};
    const d = domainRows[0] ?? {};
    const u = userRows[0] ?? {};
    const a = articleRows[0] ?? {};
    const storageTenants = (storageRows as Array<Record<string, unknown>>).map((row) => ({
      id: row.id, name: row.name, slug: row.slug, planCode: row.planCode,
      usedBytes: Number(row.storageUsedBytes ?? 0),
      quotaBytes: (Number(row.planStorageGb ?? 0) + Number(row.extraStorageGb ?? 0)) * 1073741824,
      extraStorageGb: Number(row.extraStorageGb ?? 0),
    }));
    const storageBytes = storageTenants.reduce((sum, row) => sum + row.usedBytes, 0);
    const storageQuotaBytes = storageTenants.reduce((sum, row) => sum + row.quotaBytes, 0);
    const hosting = this.hostingMetrics();

    return {
      tenants: {
        total: Number(t.total ?? 0), active: Number(t.active ?? 0), trial: Number(t.trial ?? 0),
        onboarding: Number(t.onboarding ?? 0), pastDue: Number(t.pastDue ?? 0), suspended: Number(t.suspended ?? 0),
      },
      subscriptions: {
        active: Number(s.active ?? 0), trialing: Number(s.trialing ?? 0), pastDue: Number(s.pastDue ?? 0),
        suspended: Number(s.suspended ?? 0), expiringSoon: Number(expiringSubs[0]?.c ?? 0),
      },
      mrr: Number(s.mrr ?? 0),
      arr: Number(s.arr ?? 0),
      domains: {
        total: Number(d.total ?? 0), active: Number(d.active ?? 0), sslActive: Number(d.sslActive ?? 0),
        pendingDns: Number(d.pendingDns ?? 0), provisioning: Number(d.provisioning ?? 0), failed: Number(d.failed ?? 0),
        suspended: Number(d.suspended ?? 0), expired: Number(d.expired ?? 0), expiringSoon: Number(d.expiringSoon ?? 0),
      },
      ssl: {
        issued: Number(d.sslIssued ?? 0), pending: Number(d.sslPending ?? 0), failed: Number(d.sslFailed ?? 0),
        expiringSoon: Number(d.sslExpiringSoon ?? 0),
      },
      storage: {
        totalBytes: storageBytes, quotaBytes: storageQuotaBytes, tenants: storageTenants.slice(0, 10),
      },
      storageBytes,
      hosting,
      failedProvisioningJobs: failedProvisioning,
      failedJobs,
      queue,
      users: { total: Number(u.total ?? 0), readers: Number(u.readers ?? 0), staff: Number(u.staff ?? 0) },
      articles: { total: Number(a.total ?? 0), published: Number(a.published ?? 0) },
      recentPayments: payments,
      recentAudit,
      notifications: { unread: unreadNotifications, latest: latestNotifications },
    };
  }

  async analytics(days = 30) {
    const range = Math.min(90, Math.max(1, Math.floor(days) || 30));
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (range - 1));
    const [daily, tenants, top] = await Promise.all([
      this.dataSource.query(
        "SELECT DATE_FORMAT(viewed_at, '%Y-%m-%d') day, COUNT(*) views, COUNT(DISTINCT session_hash) visitors FROM article_views WHERE viewed_at >= ? GROUP BY day ORDER BY day ASC",
        [since],
      ),
      this.dataSource.query(
        'SELECT t.id, t.name, t.slug, COUNT(v.id) views, COUNT(DISTINCT v.session_hash) visitors FROM tenants t LEFT JOIN article_views v ON v.tenant_id = t.id AND v.viewed_at >= ? WHERE t.deleted_at IS NULL GROUP BY t.id, t.name, t.slug ORDER BY views DESC LIMIT 15',
        [since],
      ),
      this.dataSource.query(
        'SELECT v.tenant_id tenantId, v.article_id articleId, COUNT(*) views, a.title_te titleTe, t.name tenantName FROM article_views v JOIN articles a ON a.id = v.article_id JOIN tenants t ON t.id = v.tenant_id WHERE v.viewed_at >= ? GROUP BY v.tenant_id, v.article_id, a.title_te, t.name ORDER BY views DESC LIMIT 10',
        [since],
      ),
    ]);
    const map = new Map<string, { views: string | number; visitors: string | number }>((daily as Array<{ day: string; views: string | number; visitors: string | number }>).map((row) => [row.day, row]));
    const series: Array<{ date: string; views: number; visitors: number }> = [];
    for (let offset = 0; offset < range; offset += 1) {
      const date = new Date(since.getTime() + offset * 86400000).toISOString().slice(0, 10);
      const row = map.get(date);
      series.push({ date, views: Number(row?.views ?? 0), visitors: Number(row?.visitors ?? 0) });
    }
    return {
      range,
      series,
      tenants: (tenants as Array<{ id: string; name: string; slug: string; views: string | number; visitors: string | number }>).map((row) => ({ ...row, views: Number(row.views), visitors: Number(row.visitors) })),
      topArticles: (top as Array<{ tenantId: string; articleId: string; views: string | number; titleTe: string; tenantName: string }>).map((row) => ({ ...row, views: Number(row.views) })),
      totals: { views: series.reduce((sum, point) => sum + point.views, 0), visitors: series.reduce((sum, point) => sum + point.visitors, 0), tenants: tenants.length },
    };
  }

  // ---------------------------------------------------------------------------
  // Tenants
  // ---------------------------------------------------------------------------

  async listTenants(params: { page?: number; pageSize?: number; q?: string; status?: string }) {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
    const qb = this.tenants.createQueryBuilder('t').where('t.deleted_at IS NULL');
    if (params.status) qb.andWhere('t.status = :status', { status: params.status });
    if (params.q) qb.andWhere('(t.name LIKE :q OR t.slug LIKE :q OR t.primary_domain LIKE :q)', { q: '%' + params.q + '%' });
    const [rows, total] = await qb.orderBy('t.created_at', 'DESC').skip((page - 1) * pageSize).take(pageSize).getManyAndCount();
    const ids = rows.map((t) => t.id);
    const [stats, subscriptions, domainCounts] = await Promise.all([
      this.tenantStats(ids),
      ids.length ? this.dataSource.query('SELECT s.tenant_id tenantId, s.id, s.plan_code planCode, s.`interval`, s.status, s.amount, s.current_period_end currentPeriodEnd, s.grace_ends_at graceEndsAt FROM tenant_subscriptions s WHERE s.tenant_id IN (' + ids.map(() => '?').join(',') + ') ORDER BY s.created_at DESC', ids) : [],
      ids.length ? this.dataSource.query('SELECT tenant_id tenantId, COUNT(*) domains, COALESCE(SUM(status = \'ssl_active\'),0) sslActive, COALESCE(SUM(status = \'failed\'),0) failedDomains FROM domains WHERE tenant_id IN (' + ids.map(() => '?').join(',') + ') GROUP BY tenant_id', ids) : [],
    ]);
    const subByTenant = new Map<string, Record<string, unknown>>();
    for (const row of subscriptions as Array<Record<string, unknown>>) if (!subByTenant.has(String(row.tenantId))) subByTenant.set(String(row.tenantId), row);
    const domainsByTenant = new Map<string, Record<string, unknown>>();
    for (const row of domainCounts as Array<Record<string, unknown>>) domainsByTenant.set(String(row.tenantId), row);
    return {
      items: rows.map((t) => {
        const stat = stats.get(t.id) ?? { users: 0, articles: 0 };
        const sub = subByTenant.get(t.id);
        const dom = domainsByTenant.get(t.id);
        return {
          id: t.id, slug: t.slug, name: t.name, status: t.status, planCode: t.planCode, planInterval: t.planInterval,
          primaryDomain: t.primaryDomain, publicLanguage: t.publicLanguage, dashboardLanguage: t.dashboardLanguage,
          trialEndsAt: t.trialEndsAt, createdAt: t.createdAt, storageUsedBytes: t.storageUsedBytes,
          url: this.tenantUrl(t), ...stat,
          subscription: sub ? { id: sub.id, status: sub.status, interval: sub.interval, amount: Number(sub.amount ?? 0), currentPeriodEnd: sub.currentPeriodEnd, graceEndsAt: sub.graceEndsAt } : null,
          domains: Number(dom?.domains ?? 0), sslActive: Number(dom?.sslActive ?? 0), failedDomains: Number(dom?.failedDomains ?? 0),
        };
      }),
      total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  private tenantUrl(tenant: Tenant): string {
    const host = tenant.primaryDomain || tenant.slug + '.' + this.config.value.PLATFORM_DOMAIN;
    return (this.config.value.NODE_ENV === 'production' ? 'https://' : 'http://') + host + (this.config.value.NODE_ENV === 'production' ? '' : ':' + (new URL(this.config.value.WEB_URL).port || '3000'));
  }

  private async tenantStats(ids: string[]): Promise<Map<string, { users: number; articles: number }>> {
    if (!ids.length) return new Map();
    const users = await this.dataSource.query('SELECT tenant_id, COUNT(*) c FROM users WHERE tenant_id IN (' + ids.map(() => '?').join(',') + ') GROUP BY tenant_id', ids);
    const articles = await this.dataSource.query('SELECT tenant_id, COUNT(*) c FROM articles WHERE tenant_id IN (' + ids.map(() => '?').join(',') + ') GROUP BY tenant_id', ids);
    const map = new Map<string, { users: number; articles: number }>();
    for (const id of ids) map.set(id, { users: 0, articles: 0 });
    for (const row of users) { const item = map.get(row.tenant_id); if (item) item.users = Number(row.c); }
    for (const row of articles) { const item = map.get(row.tenant_id); if (item) item.articles = Number(row.c); }
    return map;
  }

  async getTenant(id: string) {
    const tenant = await this.tenants.findOne({ where: { id }, withDeleted: true });
    if (!tenant) throw new NotFoundException('Tenant not found');
    const [stats, subscription, domains, invoices, payments, logs] = await Promise.all([
      this.tenantStats([id]),
      this.subscriptionRepo.findOne({ where: { tenantId: id }, order: { createdAt: 'DESC' } }),
      this.domains.find({ where: { tenantId: id }, order: { isPrimary: 'DESC', createdAt: 'ASC' } }),
      this.invoiceRepo.find({ where: { tenantId: id }, order: { createdAt: 'DESC' }, take: 20 }),
      this.paymentRepo.find({ where: { tenantId: id }, order: { createdAt: 'DESC' }, take: 20 }),
      this.provisioningLogRepo.find({ where: { tenantId: id }, order: { createdAt: 'DESC' }, take: 20 }),
    ]);
    return {
      tenant, ...(stats.get(id) ?? { users: 0, articles: 0 }), subscription,
      domains: domains.map((d) => ({ ...d, instructions: { records: this.domainProvisioning.dnsInstructions(d.domain, d.verificationToken) } })),
      invoices, payments, logs, url: this.tenantUrl(tenant),
      trialDaysRemaining: tenant.trialEndsAt ? Math.max(0, Math.ceil((tenant.trialEndsAt.getTime() - Date.now()) / 86400000)) : 0,
      plan: await this.plans.findOne({ where: { code: tenant.planCode } }),
    };
  }

  async createTenant(body: unknown) {
    const input = tenantSignupSchema.parse(body);
    const requestedPlan = typeof (body as Record<string, unknown>)?.planCode === 'string' ? String((body as Record<string, unknown>).planCode) : 'starter';
    const planCode = ['free', 'starter', 'growth', 'publisher'].includes(requestedPlan) ? requestedPlan : 'starter';
    const result = await this.provisioning.provision({
      slug: input.slug, name: input.organization, adminName: input.adminName, adminEmail: input.adminEmail,
      password: input.password, language: input.language, publicLanguage: input.language, contentLanguage: input.language,
      theme: input.theme, template: input.template, planCode: planCode as 'free' | 'starter' | 'growth' | 'publisher',
    }, this.actorId);
    return { ...result, tenant: { ...result.tenant, url: this.tenantUrl(result.tenant) } };
  }

  async setStatus(id: string, action: 'activate' | 'suspend' | 'reactivate' | 'past_due', reason?: string) {
    const tenant = await this.tenants.findOne({ where: { id } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    if (action === 'suspend') {
      tenant.status = 'suspended';
      tenant.suspendedAt = new Date();
      tenant.suspensionReason = reason?.slice(0, 500) ?? 'Suspended by platform administrator';
      for (const row of await this.domains.find({ where: { tenantId: id } })) {
        await this.domainProvisioning.log({ tenantId: id, domainId: row.id, action: 'tenant.suspend', status: 'info', message: 'Tenant suspended; TLS authorization revoked', actorId: this.actorId });
      }
    }
    if (action === 'activate' || action === 'reactivate') {
      if (tenant.status === 'onboarding') throw new BadRequestException('Finish the onboarding wizard to activate this tenant');
      tenant.status = 'active'; tenant.suspendedAt = null; tenant.suspensionReason = null;
    }
    if (action === 'past_due') tenant.status = 'past_due';
    await this.tenants.save(tenant);
    this.resolver.invalidate();
    await this.audit.record('platform.tenant.' + action, 'tenant', id, { reason });
    return { ok: true, status: tenant.status };
  }

  async changePlan(id: string, body: unknown) {
    return this.subscriptions.changePlan(id, body, this.actorId);
  }

  async softDelete(id: string) {
    const tenant = await this.tenants.findOne({ where: { id } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    tenant.status = 'deleted';
    await this.tenants.save(tenant);
    await this.tenants.softDelete(id);
    this.resolver.invalidate();
    await this.audit.record('platform.tenant.delete', 'tenant', id, { slug: tenant.slug });
    return { ok: true };
  }

  async impersonate(tenantId: string, targetUserId?: string) {
    const tenant = await this.tenants.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    const target = targetUserId
      ? await this.users.findOne({ where: { id: targetUserId, tenantId } })
      : await this.users.findOne({ where: { tenantId, role: 'tenant_admin', isActive: true } });
    if (!target) throw new NotFoundException('No active administrator found for this publication');
    if (target.role === 'super_admin') throw new BadRequestException('Cannot impersonate a platform administrator');
    const token = await this.jwt.signAsync(
      { sub: target.id, scope: 'impersonate', tenantId, actorId: this.context.currentUser().id, nonce: randomUUID() },
      { secret: this.config.value.JWT_ACCESS_SECRET, expiresIn: '2m' },
    );
    await this.impersonations.save(this.impersonations.create({
      tokenHash: this.crypto.sha256(token), tenantId, userId: target.id,
      actorId: this.context.currentUser().id as string, expiresAt: new Date(Date.now() + 120000),
    }));
    await this.audit.record('platform.impersonate.start', 'user', target.id, { tenantId, targetEmail: target.email });
    const base = this.tenantUrl(tenant);
    return { url: base + '/impersonate?token=' + encodeURIComponent(token), expiresIn: 120 };
  }

  // ---------------------------------------------------------------------------
  // Plans, coupons, subscriptions, invoices, payments, revenue
  // ---------------------------------------------------------------------------

  async listPlans() { return this.subscriptions.listPlans(); }
  async updatePlan(code: string, body: unknown) { return this.subscriptions.updatePlan(code, body); }
  async listCoupons() { return this.subscriptions.listCoupons(); }
  async createCoupon(body: unknown) { return this.subscriptions.createCoupon(body); }
  async updateCoupon(id: string, body: unknown) { return this.subscriptions.updateCoupon(id, body); }
  async removeCoupon(id: string) { return this.subscriptions.removeCoupon(id); }
  async listSubscriptions(params: { status?: string; tenantId?: string }) { return this.subscriptions.listSubscriptions(params); }
  async renewSubscription(id: string, options: { markPaid?: boolean } = {}) { return this.subscriptions.renewSubscription(id, this.actorId, options); }
  async cancelSubscription(id: string) { return this.subscriptions.cancelSubscription(id, this.actorId); }
  async addStorage(tenantId: string, gb: number) { return this.subscriptions.addStorage(tenantId, gb, this.actorId); }
  async listInvoices(params: { tenantId?: string; status?: string }) { return this.subscriptions.listInvoices(params); }
  async markInvoicePaid(id: string) { return this.subscriptions.markInvoicePaid(id, this.actorId); }
  async listPayments(params: { tenantId?: string }) { return this.subscriptions.listPayments(params); }
  async revenueReport() { return this.subscriptions.revenueReport(); }

  // ---------------------------------------------------------------------------
  // Domains + SSL management
  // ---------------------------------------------------------------------------

  private async domainView(row: TenantDomain) {
    return {
      ...row,
      instructions: { records: this.domainProvisioning.dnsInstructions(row.domain, row.verificationToken) },
      sslExpiringSoon: Boolean(row.sslExpiresAt && row.sslExpiresAt.getTime() - Date.now() <= this.config.value.SSL_RENEW_BEFORE_DAYS * 86400000),
      expiringSoon: Boolean(row.expiresAt && row.expiresAt.getTime() - Date.now() <= this.config.value.DOMAIN_RENEW_BEFORE_DAYS * 86400000),
    };
  }

  async listDomains(params: { q?: string; status?: string; tenantId?: string; sslStatus?: string } = {}) {
    const rows = await this.dataSource.query(
      'SELECT d.*, t.name tenant_name, t.slug tenant_slug, t.status tenant_status FROM domains d JOIN tenants t ON t.id = d.tenant_id WHERE t.deleted_at IS NULL' +
      (params.tenantId ? ' AND d.tenant_id = ?' : '') +
      (params.status ? ' AND d.status = ?' : '') +
      (params.sslStatus ? ' AND d.ssl_status = ?' : '') +
      (params.q ? ' AND (d.domain LIKE ? OR t.name LIKE ? OR t.slug LIKE ?)' : '') +
      ' ORDER BY d.created_at DESC LIMIT 500',
      [
        ...(params.tenantId ? [params.tenantId] : []),
        ...(params.status ? [params.status] : []),
        ...(params.sslStatus ? [params.sslStatus] : []),
        ...(params.q ? ['%' + params.q + '%', '%' + params.q + '%', '%' + params.q + '%'] : []),
      ],
    ) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: row.id, tenantId: row.tenant_id, tenantName: row.tenant_name, tenantSlug: row.tenant_slug, tenantStatus: row.tenant_status,
      domain: row.domain, kind: row.kind, isPrimary: Boolean(row.is_primary), status: row.status, provider: row.provider,
      sslStatus: row.ssl_status, sslIssuedAt: row.ssl_issued_at, sslExpiresAt: row.ssl_expires_at, sslRenewedAt: row.ssl_renewed_at,
      sslExpiringSoon: Boolean(row.ssl_expires_at && new Date(String(row.ssl_expires_at)).getTime() - Date.now() <= this.config.value.SSL_RENEW_BEFORE_DAYS * 86400000),
      expiresAt: row.expires_at, expiringSoon: Boolean(row.expires_at && new Date(String(row.expires_at)).getTime() - Date.now() <= this.config.value.DOMAIN_RENEW_BEFORE_DAYS * 86400000),
      renewedAt: row.renewed_at, autoRenew: Boolean(row.auto_renew), activatedAt: row.activated_at,
      suspendedAt: row.suspended_at, suspensionReason: row.suspension_reason, provisionAttempts: row.provision_attempts,
      failureReason: row.failure_reason, lastError: row.last_error, verificationToken: row.verification_token,
      lastCheckedAt: row.last_checked_at, dnsLastVerifiedAt: row.dns_last_verified_at, createdAt: row.created_at,
      instructions: { records: this.domainProvisioning.dnsInstructions(String(row.domain), String(row.verification_token)) },
    }));
  }

  async getDomain(id: string) {
    const record = await this.domains.findOne({ where: { id } });
    if (!record) throw new NotFoundException('Domain not found');
    const tenant = await this.tenants.findOne({ where: { id: record.tenantId } });
    const logs = await this.domainProvisioning.listLogs({ domainId: id, limit: 100 });
    return { domain: await this.domainView(record), tenant: tenant ? { id: tenant.id, name: tenant.name, slug: tenant.slug, status: tenant.status } : null, logs };
  }

  async createDomain(body: { tenantId?: string; domain?: string; alias?: boolean }) {
    if (!body.tenantId) throw new BadRequestException('tenantId is required');
    const tenant = await this.tenants.findOne({ where: { id: body.tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    const domain = assertSafeDomain(body.domain ?? '');
    if (domain === this.config.value.PLATFORM_HOST.toLowerCase()) throw new BadRequestException('That domain belongs to the platform');
    if (await this.domains.findOne({ where: { domain } })) throw new BadRequestException('This domain is already assigned to a publication');
    const isPlatform = this.domainProvisioning.isPlatformSubdomain(domain);
    if (isPlatform && this.domainProvisioning.platformSlug(domain) !== tenant.slug) throw new BadRequestException('Platform subdomains must match the publication slug');
    const plan = await this.plans.findOne({ where: { code: tenant.planCode } });
    const existing = await this.domains.find({ where: { tenantId: tenant.id } });
    const customCount = existing.filter((row) => !this.domainProvisioning.isPlatformSubdomain(row.domain)).length;
    if (!isPlatform && customCount >= Math.max(0, plan?.customDomains ?? 0)) throw new BadRequestException('The plan allows ' + (plan?.customDomains ?? 0) + ' custom domains and aliases');
    const token = 'np-' + randomBytes(16).toString('hex');
    const record = await this.domains.save(this.domains.create({
      tenantId: tenant.id, domain, kind: isPlatform ? 'platform' : (body.alias ? 'alias' : 'custom'),
      isPrimary: false, status: 'pending_dns', sslStatus: 'none', verificationToken: token,
      dnsRecords: this.domainProvisioning.dnsInstructions(domain, token),
      expiresAt: new Date(Date.now() + 365 * 86400000),
    }));
    await this.domainProvisioning.log({ tenantId: tenant.id, domainId: record.id, action: body.alias ? 'domain.alias.add' : 'domain.add', status: 'info', message: 'Domain added by platform admin', actorId: this.actorId });
    await this.audit.record('platform.domain.create', 'domain', record.id, { tenantId: tenant.id, domain, alias: Boolean(body.alias) });
    if (isPlatform) {
      await this.domainProvisioning.verifyOwnership(record.id, this.actorId);
      if (!existing.some((row) => row.isPrimary)) await this.setPrimaryDomain(record.id);
      return this.getDomain(record.id);
    }
    return this.getDomain(record.id);
  }

  async verifyDomain(id: string) {
    const record = await this.domains.findOne({ where: { id } });
    if (!record) throw new NotFoundException('Domain not found');
    return this.domainProvisioning.verifyOwnership(id, this.actorId);
  }

  async provisionDomain(id: string) {
    const record = await this.domains.findOne({ where: { id } });
    if (!record) throw new NotFoundException('Domain not found');
    return this.domainProvisioning.provisionDomain(id, this.actorId, { retry: true });
  }

  async retryProvisioning(id: string) {
    const record = await this.domains.findOne({ where: { id } });
    if (!record) throw new NotFoundException('Domain not found');
    return this.domainProvisioning.retryProvisioning(id, this.actorId);
  }

  async refreshSsl(id: string) { return this.domainProvisioning.refreshSsl(id, this.actorId); }
  async renewSsl(id: string) { return this.domainProvisioning.renewSsl(id, this.actorId); }
  async renewDomain(id: string, years = 1) { return this.domainProvisioning.renewDomain(id, years, this.actorId); }
  async suspendDomain(id: string, reason?: string) { return this.domainProvisioning.suspendDomain(id, reason ?? null, this.actorId); }
  async reactivateDomain(id: string) { return this.domainProvisioning.reactivateDomain(id, this.actorId); }

  async setPrimaryDomain(id: string) {
    const record = await this.domains.findOne({ where: { id } });
    if (!record) throw new NotFoundException('Domain not found');
    if (!['verified', 'provisioning', 'ssl_active'].includes(record.status)) throw new BadRequestException('Verify the domain before making it primary');
    const tenant = await this.tenants.findOne({ where: { id: record.tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    await this.domains.update({ tenantId: record.tenantId }, { isPrimary: false });
    record.isPrimary = true;
    await this.domains.save(record);
    tenant.primaryDomain = record.domain;
    await this.tenants.save(tenant);
    await this.domainProvisioning.log({ tenantId: tenant.id, domainId: record.id, action: 'domain.primary', status: 'success', message: 'Primary domain changed', actorId: this.actorId });
    await this.audit.record('platform.domain.primary', 'domain', record.id, { domain: record.domain });
    this.resolver.invalidate();
    return { ok: true, primaryDomain: record.domain };
  }

  async removeDomain(id: string) {
    const record = await this.domains.findOne({ where: { id } });
    if (!record) throw new NotFoundException('Domain not found');
    if (record.isPrimary) throw new BadRequestException('Choose another primary domain first');
    if (this.domainProvisioning.isPlatformSubdomain(record.domain)) throw new BadRequestException('The default platform subdomain cannot be removed');
    await this.domains.remove(record);
    await this.domainProvisioning.log({ tenantId: record.tenantId, domainId: null, action: 'domain.remove', status: 'success', message: 'Removed domain ' + record.domain, actorId: this.actorId });
    await this.audit.record('platform.domain.remove', 'domain', id, { domain: record.domain, tenantId: record.tenantId });
    this.resolver.invalidate();
    return { ok: true };
  }

  async provisioningLogs(params: { tenantId?: string; domainId?: string; status?: string; limit?: number }) {
    return this.domainProvisioning.listLogs(params);
  }

  async listSsl(params: { status?: string } = {}) {
    const rows = await this.listDomains(params);
    return rows.map((row) => ({
      id: row.id, domain: row.domain, tenantId: row.tenantId, tenantName: row.tenantName, tenantSlug: row.tenantSlug,
      kind: row.kind, status: row.status, sslStatus: row.sslStatus, provider: row.provider,
      sslIssuedAt: row.sslIssuedAt, sslExpiresAt: row.sslExpiresAt, sslRenewedAt: row.sslRenewedAt,
      sslExpiringSoon: row.sslExpiringSoon, failureReason: row.failureReason, provisionAttempts: row.provisionAttempts,
      expiresAt: row.expiresAt,
    }));
  }

  // ---------------------------------------------------------------------------
  // Hosting & storage
  // ---------------------------------------------------------------------------

  async hosting() {
    const rows = await this.dataSource.query(
      'SELECT t.id, t.name, t.slug, t.status, t.plan_code planCode, t.storage_used_bytes storageUsedBytes, t.extra_storage_gb extraStorageGb, COALESCE(p.storage_gb,0) planStorageGb, COALESCE(p.extra_storage_price,0) extraStoragePrice, (SELECT COUNT(*) FROM domains d WHERE d.tenant_id = t.id) domains FROM tenants t LEFT JOIN plans p ON p.code = t.plan_code WHERE t.deleted_at IS NULL ORDER BY t.storage_used_bytes DESC',
    ) as Array<Record<string, unknown>>;
    const tenants = rows.map((row) => ({
      id: row.id, name: row.name, slug: row.slug, status: row.status, planCode: row.planCode,
      usedBytes: Number(row.storageUsedBytes ?? 0), extraStorageGb: Number(row.extraStorageGb ?? 0),
      quotaBytes: (Number(row.planStorageGb ?? 0) + Number(row.extraStorageGb ?? 0)) * 1073741824,
      extraStoragePrice: Number(row.extraStoragePrice ?? 0), domains: Number(row.domains ?? 0),
    }));
    const failedLogs = await this.domainProvisioning.listLogs({ status: 'failed', limit: 25 });
    const storageDriver = this.config.value.STORAGE_DRIVER;
    return {
      hosting: this.hostingMetrics(),
      storage: {
        driver: storageDriver,
        totalUsedBytes: tenants.reduce((sum, t) => sum + t.usedBytes, 0),
        totalQuotaBytes: tenants.reduce((sum, t) => sum + t.quotaBytes, 0),
        tenants,
      },
      provisioning: {
        provider: this.config.value.PROVISIONING_MODE,
        caddyAskUrl: this.config.value.CADDY_ASK_URL,
        failedLogs,
        failedJobs: await this.provisioningLogRepo.count({ where: { status: 'failed' } }),
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Platform users
  // ---------------------------------------------------------------------------

  async listUsers(params: { q?: string; role?: string; tenantId?: string; page?: number; pageSize?: number }) {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
    const qb = this.users.createQueryBuilder('u')
      .leftJoin(Tenant, 't', 't.id = u.tenant_id')
      .select(['u.id AS id', 'u.tenant_id AS tenantId', 'u.name AS name', 'u.email AS email', 'u.role AS role', 'u.is_active AS isActive', 'u.two_factor_enabled AS twoFactorEnabled', 'u.last_login_at AS lastLoginAt', 'u.preferences AS preferences', 'u.created_at AS createdAt', 't.name AS tenantName', 't.slug AS tenantSlug'])
      .where('1 = 1');
    if (params.role) qb.andWhere('u.role = :role', { role: params.role });
    if (params.tenantId) qb.andWhere('u.tenant_id = :tenantId', { tenantId: params.tenantId });
    if (params.q) qb.andWhere('(u.name LIKE :q OR u.email LIKE :q)', { q: '%' + params.q + '%' });
    const total = await qb.getCount();
    const raw = await qb.orderBy('u.created_at', 'DESC').offset((page - 1) * pageSize).limit(pageSize).getRawMany() as Array<Record<string, unknown>>;
    return {
      items: raw.map((row) => ({
        id: row.id, tenantId: row.tenantId, tenantName: row.tenantName, tenantSlug: row.tenantSlug,
        name: row.name, email: row.email, role: row.role, isActive: Boolean(row.isActive),
        twoFactorEnabled: Boolean(row.twoFactorEnabled), lastLoginAt: row.lastLoginAt, createdAt: row.createdAt,
        preferences: typeof row.preferences === 'string' ? JSON.parse(row.preferences) : row.preferences,
      })),
      total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async updateUser(id: string, body: { isActive?: boolean; role?: string }) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.role === 'super_admin') throw new BadRequestException('Platform administrator accounts cannot be changed here');
    if (body.isActive === false && id === this.actorId) throw new BadRequestException('You cannot deactivate your own account');
    if (body.isActive !== undefined) user.isActive = body.isActive;
    if (body.isActive === false) {
      await this.dataSource.query('UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL', [id]);
    }
    await this.users.save(user);
    await this.audit.record('platform.user.update', 'user', id, { isActive: user.isActive, actorId: this.actorId });
    return { ok: true, id: user.id, isActive: user.isActive };
  }

  // ---------------------------------------------------------------------------
  // System settings + notifications
  // ---------------------------------------------------------------------------

  async getSettings() {
    const rows = await this.settingsRepo.find();
    const stored: Record<string, unknown> = {};
    for (const row of rows) stored[row.key] = row.value;
    return {
      ...DEFAULT_PLATFORM_SETTINGS,
      ...stored,
      // Read-only runtime information
      provisioningMode: this.config.value.PROVISIONING_MODE,
      platformDomain: this.config.value.PLATFORM_DOMAIN,
      platformHost: this.config.value.PLATFORM_HOST,
      caddyAskUrl: this.config.value.CADDY_ASK_URL,
      storageDriver: this.config.value.STORAGE_DRIVER,
      supportedLanguages: ['en', 'te'],
      superAdminLanguage: 'en',
    };
  }

  async updateSettings(body: unknown) {
    const data = platformSettingsSchema.parse(body);
    const current = await this.getSettings();
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      if (key === 'superAdminLanguage') continue; // Super Admin dashboard stays English
      const setting = await this.settingsRepo.findOne({ where: { key } });
      if (setting) { setting.value = value; await this.settingsRepo.save(setting); }
      else await this.settingsRepo.save(this.settingsRepo.create({ key, value }));
    }
    await this.audit.record('platform.settings.update', 'platform', undefined, { keys: Object.keys(data), actorId: this.actorId });
    return { ...current, ...data, superAdminLanguage: 'en' };
  }

  async listNotifications(params: { unread?: boolean }) { return this.notifications.list(params); }
  async markNotificationsRead(id?: string) { return this.notifications.markRead(id); }

  // ---------------------------------------------------------------------------
  // Jobs, audit logs, health
  // ---------------------------------------------------------------------------

  async jobs(status?: string) {
    return this.jobRepo.find({ where: status ? { status } : {}, order: { createdAt: 'DESC' }, take: 200 });
  }

  async retryJob(id: string) {
    const job = await this.jobRepo.findOne({ where: { id } });
    if (!job) throw new NotFoundException('Job not found');
    job.status = 'queued'; job.attempts = 0; job.availableAt = new Date(); job.lastError = null;
    await this.jobRepo.save(job);
    await this.audit.record('platform.job.retry', 'job', id, { type: job.type });
    return { ok: true };
  }

  async auditLogsList(params: { page?: number; tenantId?: string; action?: string }) {
    const page = Math.max(1, params.page ?? 1);
    const qb = this.auditLogs.createQueryBuilder('a');
    if (params.tenantId) qb.andWhere('a.tenant_id = :tenantId', { tenantId: params.tenantId });
    if (params.action) qb.andWhere('a.action LIKE :action', { action: '%' + params.action + '%' });
    const [rows, total] = await qb.orderBy('a.created_at', 'DESC').skip((page - 1) * 50).take(50).getManyAndCount();
    return { items: rows, total, page };
  }

  async queueStats() { return this.queue.stats(); }

  async platformHealth() {
    const [db, failedJobs, failedProvisioning] = await Promise.all([
      this.dataSource.query('SELECT 1').then(() => true).catch(() => false),
      this.jobRepo.count({ where: { status: 'failed' } }),
      this.provisioningLogRepo.count({ where: { status: 'failed' } }),
    ]);
    return {
      database: db,
      storage: { driver: this.config.value.STORAGE_DRIVER },
      queue: await this.queue.stats(),
      provisioning: {
        mode: this.config.value.PROVISIONING_MODE,
        askUrl: this.config.value.CADDY_ASK_URL,
        failedJobs: failedProvisioning,
      },
      failedJobs,
      uptime: process.uptime(),
      node: process.version,
      hosting: this.hostingMetrics(),
    };
  }
}
