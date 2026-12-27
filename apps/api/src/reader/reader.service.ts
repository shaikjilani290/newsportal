import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { readerPreferencesSchema } from '@news/shared';
import { Bookmark, ReadingHistory, ReaderSubscription, User, Article, Comment } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';

@Injectable()
export class ReaderService {
  constructor(
    private readonly context: TenantContextService,
    private readonly dataSource: DataSource,
    @InjectRepository(Bookmark) private readonly bookmarks: Repository<Bookmark>,
    @InjectRepository(ReadingHistory) private readonly history: Repository<ReadingHistory>,
    @InjectRepository(ReaderSubscription) private readonly subscriptions: Repository<ReaderSubscription>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Article) private readonly articles: Repository<Article>,
    @InjectRepository(Comment) private readonly comments: Repository<Comment>,
  ) {}

  private get tenantId(): string { return this.context.getOrThrow().tenantId as string; }
  private get userId(): string { return this.context.currentUser().id ?? ''; }

  async bookmark(articleId: string) {
    const article = await this.articles.findOne({ where: { id: articleId, tenantId: this.tenantId, status: 'published' } });
    if (!article) throw new NotFoundException('Article not found');
    const existing = await this.bookmarks.findOne({ where: { tenantId: this.tenantId, userId: this.userId, articleId } });
    if (existing) { await this.bookmarks.remove(existing); return { bookmarked: false }; }
    await this.bookmarks.save(this.bookmarks.create({ tenantId: this.tenantId, userId: this.userId, articleId }));
    return { bookmarked: true };
  }

  private async summaryMap(ids: string[]): Promise<Map<string, Record<string, unknown>>> {
    if (!ids.length) return new Map();
    const rows = await this.dataSource.query(
      'SELECT a.id, a.title_te, a.title_en, a.slug, a.summary_te, a.summary_en, a.published_at, a.updated_at, a.is_breaking, a.is_premium, a.views, a.reading_minutes, c.slug AS category_slug, c.name_te AS category_name_te, c.name_en AS category_name_en, c.color AS category_color ' +
      'FROM articles a LEFT JOIN categories c ON c.id = a.category_id AND c.tenant_id = a.tenant_id ' +
      "WHERE a.tenant_id = ? AND a.status = 'published' AND a.id IN (" + ids.map(() => '?').join(',') + ')',
      [this.tenantId, ...ids],
    ) as Array<Record<string, unknown>>;
    return new Map(rows.map((row) => [String(row.id), {
      id: row.id, titleTe: row.title_te, titleEn: row.title_en, slug: row.slug,
      summaryTe: row.summary_te, summaryEn: row.summary_en, imageUrl: null, image: null,
      category: row.category_slug ? { slug: row.category_slug, nameTe: row.category_name_te, nameEn: row.category_name_en, color: row.category_color } : null,
      district: null, publishedAt: row.published_at, updatedAt: row.updated_at,
      isBreaking: Boolean(row.is_breaking), isPremium: Boolean(row.is_premium),
      views: Number(row.views ?? 0), readingMinutes: Number(row.reading_minutes ?? 1),
      url: '/telugu-news/' + String(row.category_slug ?? 'news') + '/' + String(row.slug) + '-' + String(row.id),
    }]));
  }

  async listBookmarks() {
    const rows = await this.bookmarks.find({ where: { tenantId: this.tenantId, userId: this.userId }, order: { createdAt: 'DESC' }, take: 200 });
    if (!rows.length) return [];
    const map = await this.summaryMap([...new Set(rows.map((r) => r.articleId))]);
    return rows.map((r) => {
      const article = map.get(r.articleId);
      return article ? { id: r.articleId, articleId: r.articleId, savedAt: r.createdAt, article } : null;
    }).filter(Boolean);
  }

  async recordHistory(articleId: string, progress: number) {
    const article = await this.articles.findOne({ where: { id: articleId, tenantId: this.tenantId, status: 'published' } });
    if (!article) throw new NotFoundException('Article not found');
    const existing = await this.history.findOne({ where: { tenantId: this.tenantId, userId: this.userId, articleId } });
    if (existing) { existing.readAt = new Date(); existing.progress = Math.min(100, Math.max(0, progress)); await this.history.save(existing); }
    else await this.history.save(this.history.create({ tenantId: this.tenantId, userId: this.userId, articleId, readAt: new Date(), progress: Math.min(100, Math.max(0, progress)) }));
    return { ok: true };
  }

  async listHistory() {
    const rows = await this.history.find({ where: { tenantId: this.tenantId, userId: this.userId }, order: { readAt: 'DESC' }, take: 100 });
    if (!rows.length) return [];
    const map = await this.summaryMap([...new Set(rows.map((r) => r.articleId))]);
    return rows.map((r) => {
      const article = map.get(r.articleId);
      return article ? { id: r.articleId, articleId: r.articleId, article, progress: r.progress, readAt: r.readAt, viewedAt: r.readAt } : null;
    }).filter(Boolean);
  }

  async clearHistory() {
    await this.history.delete({ tenantId: this.tenantId, userId: this.userId });
    return { ok: true };
  }

  async preferences() {
    const user = await this.users.findOne({ where: { id: this.userId } });
    if (!user) throw new NotFoundException('Profile not found');
    return { preferences: user.preferences ?? {} };
  }

  async updatePreferences(input: Record<string, unknown>) {
    const parsed = readerPreferencesSchema.safeParse(input ?? {});
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((issue) => issue.message));
    const next: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(parsed.data)) if (value !== undefined) next[key] = value;
    const user = await this.users.findOne({ where: { id: this.userId } });
    if (!user) throw new NotFoundException('Profile not found');
    const previous = (user.preferences ?? {}) as Record<string, unknown>;
    user.preferences = { ...previous, ...next, ...(next.mobile && typeof previous.mobile === 'object' ? { mobile: { ...(previous.mobile as Record<string, unknown>), ...(next.mobile as Record<string, unknown>) } } : {}) };
    await this.users.save(user);
    return { preferences: user.preferences };
  }

  async updateProfile(name: string) {
    if (name.trim().length < 2) throw new BadRequestException('Name is too short');
    await this.users.update(this.userId, { name: name.trim().slice(0, 100) });
    return { ok: true, name };
  }

  async subscription() {
    const row = await this.subscriptions.findOne({ where: { tenantId: this.tenantId, userId: this.userId }, order: { createdAt: 'DESC' } });
    if (!row) return { active: false, subscription: null };
    const active = row.status === 'active' && row.endsAt > new Date();
    return { active, subscription: row };
  }

  async myComments() {
    return this.comments.find({ where: { tenantId: this.tenantId, userId: this.userId }, order: { createdAt: 'DESC' }, take: 100 });
  }
}
