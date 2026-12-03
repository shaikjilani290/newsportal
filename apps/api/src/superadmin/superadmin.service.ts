import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { DataSource, Repository } from 'typeorm';
import { planSchema, tenantSignupSchema } from '@news/shared';
import { randomUUID } from 'node:crypto';
import {
  AuditLog, ImpersonationToken, Job, Plan, Tenant, User, TenantSubscription,
} from '../database/entities';
import { AppConfigService } from '../config/app-config.service';
import { AuditService } from '../common/services/audit.service';
import { CryptoService } from '../common/services/crypto.service';
import { TenantContextService } from '../common/context/tenant-context';
import { ProvisioningService } from './provisioning.service';
import { JOB_QUEUE, type JobQueue } from '../common/queue/queue.interface';

@Injectable()
export class SuperadminService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly crypto: CryptoService,
    private readonly context: TenantContextService,
    private readonly provisioning: ProvisioningService,
    private readonly jwt: JwtService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(TenantSubscription) private readonly subscriptions: Repository<TenantSubscription>,
    @InjectRepository(ImpersonationToken) private readonly impersonations: Repository<ImpersonationToken>,
    @InjectRepository(Job) private readonly jobRepo: Repository<Job>,
    @InjectRepository(AuditLog) private readonly auditLogs: Repository<AuditLog>,
  ) {}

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

async overview() {
    const [tenants, users, articles, revenues, queue, failedJobs, storage, recentAudit] = await Promise.all([
      this.dataSource.query("SELECT COUNT(*) total, SUM(status = 'active') active, SUM(status = 'trial') trial, SUM(status = 'past_due') pastDue, SUM(status = 'suspended') suspended FROM tenants WHERE deleted_at IS NULL"),
      this.dataSource.query("SELECT COUNT(*) total, SUM(role = 'reader') readers FROM users"),
      this.dataSource.query('SELECT COUNT(*) total, SUM(status = ?) published FROM articles', ['published']),
      this.dataSource.query("SELECT COALESCE(SUM(amount),0) mrr FROM tenant_subscriptions WHERE status = 'active' AND current_period_end > UTC_TIMESTAMP()"),
      this.queue.stats(),
      this.jobRepo.count({ where: { status: 'failed' } }),
      this.dataSource.query('SELECT COALESCE(SUM(storage_used_bytes),0) bytes FROM tenants WHERE deleted_at IS NULL'),
      this.auditLogs.find({ order: { createdAt: 'DESC' }, take: 8 }),
    ]);
    return {
      tenants: { total: Number(tenants[0]?.total ?? 0), active: Number(tenants[0]?.active ?? 0), trial: Number(tenants[0]?.trial ?? 0), pastDue: Number(tenants[0]?.pastDue ?? 0), suspended: Number(tenants[0]?.suspended ?? 0) },
      users: { total: Number(users[0]?.total ?? 0), readers: Number(users[0]?.readers ?? 0) },
      articles: { total: Number(articles[0]?.total ?? 0), published: Number(articles[0]?.published ?? 0) },
      mrr: Number(revenues[0]?.mrr ?? 0),
      queue, failedJobs, storageBytes: Number(storage[0]?.bytes ?? 0),
      recentAudit,
    };
  }

  async listTenants(params: { page?: number; pageSize?: number; q?: string; status?: string }) {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
    const qb = this.tenants.createQueryBuilder('t').where('t.deleted_at IS NULL');
    if (params.status) qb.andWhere('t.status = :status', { status: params.status });
    if (params.q) qb.andWhere('(t.name LIKE :q OR t.slug LIKE :q OR t.primary_domain LIKE :q)', { q: '%' + params.q + '%' });
    const [rows, total] = await qb.orderBy('t.created_at', 'DESC').skip((page - 1) * pageSize).take(pageSize).getManyAndCount();
    const stats = await this.tenantStats(rows.map((t) => t.id));
    return {
      items: rows.map((t) => ({
        id: t.id, slug: t.slug, name: t.name, status: t.status, planCode: t.planCode, primaryDomain: t.primaryDomain,
        trialEndsAt: t.trialEndsAt, createdAt: t.createdAt, storageUsedBytes: t.storageUsedBytes,
        url: this.tenantUrl(t), ...(stats.get(t.id) ?? { users: 0, articles: 0 }),
      })),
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
    const [stats, subscription, domains] = await Promise.all([
      this.tenantStats([id]),
      this.subscriptions.findOne({ where: { tenantId: id }, order: { createdAt: 'DESC' } }),
      this.dataSource.query('SELECT * FROM domains WHERE tenant_id = ? ORDER BY is_primary DESC', [id]),
    ]);
    return { tenant, ...(stats.get(id) ?? {}), subscription, domains, url: this.tenantUrl(tenant), trialDaysRemaining: tenant.trialEndsAt ? Math.max(0, Math.ceil((tenant.trialEndsAt.getTime() - Date.now()) / 86400000)) : 0 };
  }

  async createTenant(body: unknown) {
    const input = tenantSignupSchema.parse(body);
    return this.provisioning.provision({
      slug: input.slug, name: input.organization, adminName: input.adminName, adminEmail: input.adminEmail,
      password: input.password, language: input.language, theme: input.theme, template: input.template, planCode: 'free',
    });
  }

  async setStatus(id: string, action: 'activate' | 'suspend' | 'reactivate' | 'past_due', reason?: string) {
    const tenant = await this.tenants.findOne({ where: { id } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    if (action === 'suspend') { tenant.status = 'suspended'; tenant.suspendedAt = new Date(); tenant.suspensionReason = reason?.slice(0, 500) ?? 'Suspended by platform administrator'; }
    if (action === 'activate' || action === 'reactivate') { tenant.status = 'active'; tenant.suspendedAt = null; tenant.suspensionReason = null; }
    if (action === 'past_due') tenant.status = 'past_due';
    await this.tenants.save(tenant);
    await this.audit.record('platform.tenant.' + action, 'tenant', id, { reason });
    return { ok: true, status: tenant.status };
  }

  async changePlan(id: string, planCode: string, months = 1) {
    const tenant = await this.tenants.findOne({ where: { id } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    const plan = await this.plans.findOne({ where: { code: planCode } });
    if (!plan) throw new NotFoundException('Plan not found');
    tenant.planCode = plan.code;
    tenant.planId = plan.id;
    if (tenant.status === 'trial') tenant.status = 'active';
    await this.tenants.save(tenant);
    const periodEnd = new Date(Date.now() + Math.max(1, months) * 30 * 86400000);
    await this.subscriptions.save(this.subscriptions.create({
      tenantId: id, planCode: plan.code, provider: 'manual', status: 'active', amount: plan.priceMonthly * Math.max(1, months),
      currentPeriodStart: new Date(), currentPeriodEnd: periodEnd, metadata: { changedBy: this.context.currentUser().id },
    }));
    await this.audit.record('platform.tenant.plan', 'tenant', id, { planCode });
    return { ok: true, planCode: plan.code };
  }

  async softDelete(id: string) {
    const tenant = await this.tenants.findOne({ where: { id } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    tenant.status = 'deleted';
    await this.tenants.save(tenant);
    await this.tenants.softDelete(id);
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

  async listPlans() { return this.plans.find({ order: { priceMonthly: 'ASC' } }); }

  async updatePlan(code: string, body: unknown) {
    const data = planSchema.partial().parse(body);
    const plan = await this.plans.findOne({ where: { code } });
    if (!plan) throw new NotFoundException('Plan not found');
    Object.assign(plan, data);
    await this.plans.save(plan);
    await this.audit.record('platform.plan.update', 'plan', plan.id, { code });
    return plan;
  }

  async jobs(status?: string) {
    return this.jobRepo.find({ where: status ? { status } : {}, order: { createdAt: 'DESC' }, take: 200 });
  }

  async retryJob(id: string) {
    const job = await this.jobRepo.findOne({ where: { id } });
    if (!job) throw new NotFoundException('Job not found');
    job.status = 'queued'; job.attempts = 0; job.availableAt = new Date(); job.lastError = null;
    await this.jobRepo.save(job);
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
    const [db, storage] = await Promise.all([
      this.dataSource.query('SELECT 1').then(() => true).catch(() => false),
      Promise.resolve({ driver: this.config.value.STORAGE_DRIVER }),
    ]);
    return { database: db, storage, queue: await this.queue.stats(), uptime: process.uptime(), node: process.version };
  }
}