import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Bookmark, ReadingHistory, ReaderSubscription, User, Article, Comment } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';

@Injectable()
export class ReaderService {
  constructor(
    private readonly context: TenantContextService,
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

  async listBookmarks() {
    const rows = await this.bookmarks.find({ where: { tenantId: this.tenantId, userId: this.userId }, order: { createdAt: 'DESC' }, take: 200 });
    if (!rows.length) return [];
    const ids = rows.map((r) => r.articleId);
    const articles = await this.articles.createQueryBuilder('a').where('a.tenant_id = :tenantId AND a.id IN (:...ids)', { tenantId: this.tenantId, ids }).andWhere('a.status = :status', { status: 'published' }).getMany();
    const map = new Map(articles.map((a) => [a.id, a]));
    return rows.map((r) => { const a = map.get(r.articleId); return a ? { id: a.id, titleTe: a.titleTe, slug: a.slug, summaryTe: a.summaryTe, publishedAt: a.publishedAt, savedAt: r.createdAt } : null; }).filter(Boolean);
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
    const articles = await this.articles.find({ where: { tenantId: this.tenantId, id: In(rows.map((r) => r.articleId)) } });
    const byId = new Map(articles.map((a) => [a.id, a]));
    return rows.map((r) => { const a = byId.get(r.articleId); return a ? { id: a.id, titleTe: a.titleTe, slug: a.slug, readAt: r.readAt, progress: r.progress } : null; }).filter(Boolean);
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
    const allowed = ['language', 'districts', 'categories', 'breakingAlerts', 'dailyDigest', 'epaperAlerts'];
    const next: Record<string, unknown> = {};
    for (const key of allowed) if (key in input) next[key] = input[key];
    const user = await this.users.findOne({ where: { id: this.userId } });
    if (!user) throw new NotFoundException('Profile not found');
    user.preferences = { ...(user.preferences ?? {}), ...next };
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
