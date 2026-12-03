import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { Article, ArticleView } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';

interface DailyRow { day: string; views: string | number; visitors: string | number }
interface TopRow { article_id: string; views: string | number }

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly context: TenantContextService,
    @InjectRepository(ArticleView) private readonly views: Repository<ArticleView>,
    @InjectRepository(Article) private readonly articles: Repository<Article>,
  ) {}

  private get tenantId(): string {
    return this.context.getOrThrow().tenantId as string;
  }

  private clampDays(value: number): number {
    return Number.isFinite(value) ? Math.min(90, Math.max(1, Math.floor(value))) : 30;
  }

  async overview(days = 30) {
    const range = this.clampDays(days);
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (range - 1));
    const tenantId = this.tenantId;

    const [daily, top, totals, totalsPrevious, articles] = await Promise.all([
      this.views
        .createQueryBuilder('v')
        .select("DATE_FORMAT(v.viewedAt, '%Y-%m-%d')", 'day')
        .addSelect('COUNT(*)', 'views')
        .addSelect('COUNT(DISTINCT v.sessionHash)', 'visitors')
        .where('v.tenantId = :tenantId AND v.viewedAt >= :since', { tenantId, since })
        .groupBy('day')
        .orderBy('day', 'ASC')
        .getRawMany<DailyRow>(),
      this.views
        .createQueryBuilder('v')
        .select('v.articleId', 'article_id')
        .addSelect('COUNT(*)', 'views')
        .where('v.tenantId = :tenantId AND v.viewedAt >= :since', { tenantId, since })
        .groupBy('v.articleId')
        .orderBy('views', 'DESC')
        .limit(10)
        .getRawMany<TopRow>(),
      this.views.count({ where: { tenantId, viewedAt: Between(since, new Date()) } }),
      this.views
        .createQueryBuilder('v')
        .where('v.tenantId = :tenantId AND v.viewedAt >= :since AND v.viewedAt < :until', {
          tenantId,
          since: new Date(since.getTime() - range * 86400000),
          until: since,
        })
        .getCount(),
      this.articles.count({ where: { tenantId, status: 'published' } }),
    ]);

    const topIds = top.map((row) => row.article_id);
    const articleRows = topIds.length
      ? await this.articles.find({ where: topIds.map((id) => ({ id, tenantId })) })
      : [];
    const byId = new Map(articleRows.map((article) => [article.id, article]));
    const map = new Map(daily.map((row) => [row.day, row]));
    const series: Array<{ date: string; views: number; visitors: number }> = [];
    for (let offset = 0; offset < range; offset += 1) {
      const date = new Date(since.getTime() + offset * 86400000).toISOString().slice(0, 10);
      const row = map.get(date);
      series.push({ date, views: Number(row?.views ?? 0), visitors: Number(row?.visitors ?? 0) });
    }
    const visitors = await this.views
      .createQueryBuilder('v')
      .select('COUNT(DISTINCT v.sessionHash)', 'count')
      .where('v.tenantId = :tenantId AND v.viewedAt >= :since', { tenantId, since })
      .getRawOne<{ count: string | number }>();

    return {
      range,
      since: since.toISOString(),
      totals: {
        views: totals,
        previousViews: totalsPrevious,
        changePercent: totalsPrevious > 0 ? Math.round(((totals - totalsPrevious) / totalsPrevious) * 1000) / 10 : null,
        visitors: Number(visitors?.count ?? 0),
        publishedArticles: articles,
      },
      series,
      topArticles: top.map((row) => {
        const article = byId.get(row.article_id);
        return {
          articleId: row.article_id,
          views: Number(row.views),
          titleTe: article?.titleTe ?? 'తొలగించిన వార్త',
          titleEn: article?.titleEn ?? null,
          slug: article?.slug ?? null,
          isPremium: article?.isPremium ?? false,
        };
      }),
    };
  }

  async realtime(minutes = 30) {
    const window = Math.min(180, Math.max(5, Math.floor(minutes) || 30));
    const since = new Date(Date.now() - window * 60000);
    const tenantId = this.tenantId;
    const rows = await this.views
      .createQueryBuilder('v')
      .select('v.articleId', 'article_id')
      .addSelect('COUNT(*)', 'views')
      .where('v.tenantId = :tenantId AND v.viewedAt >= :since', { tenantId, since })
      .groupBy('v.articleId')
      .orderBy('views', 'DESC')
      .limit(5)
      .getRawMany<TopRow>();
    const ids = rows.map((row) => row.article_id);
    const articles = ids.length ? await this.articles.find({ where: ids.map((id) => ({ id, tenantId })) }) : [];
    const byId = new Map(articles.map((article) => [article.id, article]));
    return {
      windowMinutes: window,
      views: rows.reduce((sum, row) => sum + Number(row.views), 0),
      articles: rows.map((row) => ({ articleId: row.article_id, titleTe: byId.get(row.article_id)?.titleTe ?? '', views: Number(row.views) })),
    };
  }

  async record(articleId: string, session: string, ipHash: string): Promise<{ recorded: boolean }> {
    const tenantId = this.tenantId;
    const article = await this.articles.findOne({ where: { id: articleId, tenantId, status: 'published' } });
    if (!article) return { recorded: false };
    const since = new Date(Date.now() - 30 * 60000);
    const existing = await this.views
      .createQueryBuilder('v')
      .where('v.tenantId = :tenantId AND v.articleId = :articleId AND v.sessionHash = :session AND v.viewedAt >= :since', { tenantId, articleId, session, since })
      .getCount();
    if (existing > 0) return { recorded: false };
    await this.views.manager.transaction(async (manager) => {
      await manager.insert(ArticleView, { tenantId, articleId, viewedAt: new Date(), sessionHash: session, ipHash });
      await manager.increment(Article, { id: articleId, tenantId }, 'views', 1);
    });
    return { recorded: true };
  }
}
