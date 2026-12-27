import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Article, Plan, Tenant } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { AppConfigService } from '../config/app-config.service';
import { slugify } from '@news/shared';

@Injectable()
export class AdminCommonService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly context: TenantContextService,
    private readonly config: AppConfigService,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Article) private readonly articles: Repository<Article>,
  ) {}

  get tenantId(): string {
    return this.context.getOrThrow().tenantId as string;
  }

  async uniqueArticleSlug(title: string, preferred?: string, excludeId?: string): Promise<string> {
    const base = slugify(preferred || title).slice(0, 150);
    let candidate = base;
    let suffix = 2;
    for (;;) {
      const query = this.articles.createQueryBuilder('a').where('a.tenant_id = :tenantId AND a.slug = :slug', { tenantId: this.tenantId, slug: candidate });
      if (excludeId) query.andWhere('a.id != :excludeId', { excludeId });
      if (!(await query.getExists())) return candidate;
      candidate = base + '-' + suffix;
      suffix += 1;
    }
  }

  async planLimits(): Promise<{ staffSeats: number; articlesPerMonth: number; storageGb: number; epaperPagesPerMonth: number; customDomains: number; pushesPerMonth: number; extraStorageGb: number; includesDomain: boolean; features: string[] }> {
    const tenant = await this.tenants.findOne({ where: { id: this.tenantId } });
    const plan = tenant?.planCode ? await this.plans.findOne({ where: { code: tenant.planCode } }) : null;
    return {
      staffSeats: plan?.staffSeats ?? this.config.value.MAX_STAFF_SEATS_FALLBACK,
      articlesPerMonth: plan?.articlesPerMonth ?? 100,
      storageGb: (plan?.storageGb ?? this.config.value.STORAGE_QUOTA_GB) + (tenant?.extraStorageGb ?? 0),
      epaperPagesPerMonth: plan?.epaperPagesPerMonth ?? 0,
      customDomains: plan?.customDomains ?? 0,
      pushesPerMonth: plan?.pushesPerMonth ?? 0,
      extraStorageGb: tenant?.extraStorageGb ?? 0,
      includesDomain: Boolean(plan?.includesDomain),
      features: plan?.features ?? [],
    };
  }

  async enforceStaffSeats(): Promise<void> {
    const limits = await this.planLimits();
    const row = await this.dataSource.query("SELECT COUNT(*) AS c FROM users WHERE tenant_id = ? AND role != 'reader' AND is_active = 1", [this.tenantId]);
    if (Number(row[0]?.c ?? 0) >= limits.staffSeats) throw new BadRequestException('Your plan allows ' + limits.staffSeats + ' staff seats. Upgrade to add more.');
  }

  async enforceArticleQuota(): Promise<void> {
    const limits = await this.planLimits();
    const row = await this.dataSource.query("SELECT COUNT(*) AS c FROM articles WHERE tenant_id = ? AND created_at >= DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-01')", [this.tenantId]);
    if (Number(row[0]?.c ?? 0) >= limits.articlesPerMonth) throw new BadRequestException('Monthly article limit reached for your plan.');
  }

  async updateStorageUsed(bytes: number): Promise<void> {
    await this.tenants.increment({ id: this.tenantId }, 'storageUsedBytes', bytes);
  }
}
