import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, In, Repository } from 'typeorm';
import { articleSchema, type ArticleStatus, type UserRole, slugify } from '@news/shared';
import type { z } from 'zod';
import {
  Article, ArticleRevision, ArticleTag, Category, District, Media, Tag, User,
} from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { AuditService } from '../common/services/audit.service';
import { sanitizeRichText } from '../common/utils/sanitize';
import { AdminCommonService } from './admin-common.service';
import { RevalidateService } from './revalidate.service';
import { PushService } from '../push/push.service';

function cleanBody(html: string): string {
  return sanitizeRichText(html);
}

function readingMinutes(body: string): number {
  const text = body.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.min(90, Math.ceil(words / 180)));
}

@Injectable()
export class ArticlesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly context: TenantContextService,
    private readonly audit: AuditService,
    private readonly common: AdminCommonService,
    private readonly revalidate: RevalidateService,
    private readonly push: PushService,
    @InjectRepository(Article) private readonly articles: Repository<Article>,
    @InjectRepository(ArticleTag) private readonly articleTags: Repository<ArticleTag>,
    @InjectRepository(ArticleRevision) private readonly revisions: Repository<ArticleRevision>,
    @InjectRepository(Tag) private readonly tags: Repository<Tag>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(District) private readonly districts: Repository<District>,
    @InjectRepository(Media) private readonly media: Repository<Media>,
  ) {}

  private get tenantId(): string { return this.context.getOrThrow().tenantId as string; }
  private get role(): UserRole { return (this.context.currentUser().role ?? 'reporter') as UserRole; }
  private get userId(): string { return this.context.currentUser().id ?? ''; }

  private async notifyPublished(article: Article): Promise<void> {
    if (!article.sendPush || article.status !== 'published') return;
    try {
      const category = await this.categories.findOne({ where: { id: article.categoryId, tenantId: this.tenantId } });
      const url = '/telugu-news/' + (category?.slug ?? 'news') + '/' + article.slug + '-' + article.id;
      await this.push.notifyArticle({
        articleId: article.id, titleTe: article.titleTe,
        shortSummaryTe: article.shortSummaryTe, summaryTe: article.summaryTe,
        url, isBreaking: article.isBreaking,
      });
    } catch {
      // Push delivery is best-effort and must never roll back a publication.
    }
  }

  private mediaPublicUrl(key: string | null | undefined): string | null {
    return key ? '/api/media/' + key : null;
  }

  private async assertCategory(id: string): Promise<void> {
    if (!(await this.categories.findOne({ where: { id, tenantId: this.tenantId } }))) throw new BadRequestException('Category not found');
  }

  private async assertDistrict(id?: string | null): Promise<void> {
    if (id && !(await this.districts.findOne({ where: { id, tenantId: this.tenantId } }))) throw new BadRequestException('District not found');
  }

  private async assertImage(id?: string | null): Promise<void> {
    if (id && !(await this.media.findOne({ where: { id, tenantId: this.tenantId } }))) throw new BadRequestException('Image not found');
  }

  private async assertMobileImage(id?: string | null): Promise<void> {
    if (id && !(await this.media.findOne({ where: { id, tenantId: this.tenantId } }))) throw new BadRequestException('Mobile cover image not found');
  }

  private async assertAuthor(id: string): Promise<User> {
    const user = await this.dataSource.getRepository(User).findOne({ where: { id, tenantId: this.tenantId } });
    if (!user || user.role === 'reader') throw new BadRequestException('Author not found');
    return user;
  }

  async list(params: { page?: number; pageSize?: number; status?: string; category?: string; q?: string; author?: string }) {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
    const builder = this.articles.createQueryBuilder('a')
      .leftJoin(Category, 'c', 'c.id = a.category_id AND c.tenant_id = a.tenant_id')
      .leftJoin(Media, 'm', 'm.id = a.image_id AND m.tenant_id = a.tenant_id')
      .leftJoin(User, 'u', 'u.id = a.author_id')
      .select(['a', 'c.name_te AS category_name', 'c.slug AS category_slug', 'm.key AS image_key', 'u.name AS author_name'])
      .where('a.tenant_id = :tenantId', { tenantId: this.tenantId });
    if (params.status) builder.andWhere('a.status = :status', { status: params.status });
    if (params.category) builder.andWhere('c.slug = :category', { category: params.category });
    if (params.author) builder.andWhere('a.author_id = :author', { author: params.author });
    if (params.q) builder.andWhere(new Brackets((qb) => { qb.where('a.title_te LIKE :q', { q: '%' + params.q + '%' }).orWhere('a.title_en LIKE :q', { q: '%' + params.q + '%' }); }));
    if (this.role === 'reporter') builder.andWhere('a.author_id = :self', { self: this.userId });
    const { entities, raw } = await builder.orderBy('a.updated_at', 'DESC').offset((page - 1) * pageSize).limit(pageSize).getRawAndEntities();
    const total = await builder.getCount();
    return {
      items: entities.map((article: Article, index: number) => ({
        id: article.id, titleTe: article.titleTe, titleEn: article.titleEn, slug: article.slug,
        status: article.status, isBreaking: article.isBreaking, isPremium: article.isPremium,
        publishedAt: article.publishedAt, updatedAt: article.updatedAt, createdAt: article.createdAt,
        views: article.views, authorId: article.authorId,
        categoryName: raw[index]?.category_name ?? null, categorySlug: raw[index]?.category_slug ?? null,
        authorName: raw[index]?.author_name ?? null,
        imageUrl: raw[index]?.image_key ? this.mediaPublicUrl(String(raw[index].image_key)) : null,
      })),
      total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async get(id: string) {
    const article = await this.articles.findOne({ where: { id, tenantId: this.tenantId } });
    if (!article) throw new NotFoundException('Article not found');
    const [category, district, media, mobileImage, tagRows, revisions] = await Promise.all([
      this.categories.findOne({ where: { id: article.categoryId, tenantId: this.tenantId } }),
      article.districtId ? this.districts.findOne({ where: { id: article.districtId, tenantId: this.tenantId } }) : null,
      article.imageId ? this.media.findOne({ where: { id: article.imageId, tenantId: this.tenantId } }) : null,
      article.mobileImageId ? this.media.findOne({ where: { id: article.mobileImageId, tenantId: this.tenantId } }) : null,
      this.dataSource.query('SELECT t.id, t.name, t.slug FROM article_tags at JOIN tags t ON t.id = at.tag_id WHERE at.tenant_id = ? AND at.article_id = ?', [this.tenantId, article.id]),
      this.revisions.find({ where: { tenantId: this.tenantId, articleId: article.id }, order: { revision: 'DESC' }, take: 20 }),
    ]);
    return { ...article, category, district, image: media, mobileImage, tags: tagRows, revisions: revisions.map((r) => ({ id: r.id, revision: r.revision, createdAt: r.createdAt, createdBy: r.createdBy })) };
  }

  private async syncTags(articleId: string, names: string[]): Promise<void> {
    await this.articleTags.delete({ tenantId: this.tenantId, articleId });
    const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))].slice(0, 20);
    for (const name of unique) {
      const slug = slugify(name).slice(0, 80);
      let tag = await this.tags.findOne({ where: { tenantId: this.tenantId, slug } });
      if (!tag) tag = await this.tags.save(this.tags.create({ tenantId: this.tenantId, name, slug }));
      await this.articleTags.save(this.articleTags.create({ tenantId: this.tenantId, articleId, tagId: tag.id }));
    }
  }

  private async saveRevision(article: Article): Promise<void> {
    await this.revisions.save(this.revisions.create({
      tenantId: this.tenantId, articleId: article.id, revision: article.revision,
      snapshot: { titleTe: article.titleTe, titleEn: article.titleEn, slug: article.slug, summaryTe: article.summaryTe, bodyTe: article.bodyTe, bodyEn: article.bodyEn, status: article.status, seoTitle: article.seoTitle, seoDescription: article.seoDescription },
      createdBy: this.userId,
    }));
  }

  async create(input: z.infer<typeof articleSchema>) {
    const data = articleSchema.parse(input);
    if (data.status === 'published' && !['tenant_admin', 'editor', 'sub_editor'].includes(this.role)) throw new ForbiddenException('You can submit for review but cannot publish');
    await Promise.all([this.assertCategory(data.categoryId), this.assertDistrict(data.districtId), this.assertImage(data.imageId), this.assertMobileImage(data.mobileImageId)]);
    const authorId = data.authorId ?? this.userId;
    const author = await this.assertAuthor(authorId);
    if (this.role === 'reporter' && authorId !== this.userId) throw new ForbiddenException('Reporters can only author their own stories');
    await this.common.enforceArticleQuota();
    const slug = await this.common.uniqueArticleSlug(data.titleTe, data.slug);
    const publishedAt = data.publishedAt ? new Date(data.publishedAt) : (data.status === 'published' ? new Date() : null);
    const status: ArticleStatus = data.status === 'published' && publishedAt && publishedAt > new Date() ? 'scheduled' : data.status;
    const article = await this.articles.save(this.articles.create({
      tenantId: this.tenantId, titleTe: data.titleTe, titleEn: data.titleEn ?? null, slug,
      summaryTe: data.summaryTe ?? null, summaryEn: data.summaryEn ?? null,
      shortSummaryTe: data.shortSummaryTe ?? null,
      bodyTe: cleanBody(data.bodyTe), bodyEn: data.bodyEn ? cleanBody(data.bodyEn) : null,
      categoryId: data.categoryId, districtId: data.districtId ?? null, authorId,
      imageId: data.imageId ?? null, mobileImageId: data.mobileImageId ?? null, imageCaption: data.imageCaption ?? null, imageCredit: data.imageCredit ?? null,
      status, isBreaking: data.isBreaking, sendPush: data.sendPush,
      publishedAt: status === 'published' ? (publishedAt ?? new Date()) : null,
      scheduledAt: status === 'scheduled' ? publishedAt : null,
      seoTitle: data.seoTitle ?? null, seoDescription: data.seoDescription ?? null, canonicalUrl: data.canonicalUrl ?? null,
      allowComments: data.allowComments, isPremium: data.isPremium, readingMinutes: readingMinutes(data.bodyTe),
      source: null, createdBy: this.userId, updatedBy: this.userId, revision: 1,
      contentLanguage: data.contentLanguage ?? 'te',
    }));
    await this.syncTags(article.id, data.tags);
    await this.audit.record('article.create', 'article', article.id, { status: article.status, author: author.name });
    await this.revalidate.tags(['articles', 'article:' + article.id, 'category:' + data.categoryId, 'home']);
    await this.notifyPublished(article);
    return this.get(article.id);
  }

  async update(id: string, input: z.infer<typeof articleSchema>) {
    const data = articleSchema.parse(input);
    const article = await this.articles.findOne({ where: { id, tenantId: this.tenantId } });
    if (!article) throw new NotFoundException('Article not found');
    const wasPublished = article.status === 'published';
    if (this.role === 'reporter' && article.authorId !== this.userId) throw new ForbiddenException('You can only edit your own stories');
    if (article.status === 'published' && !['tenant_admin', 'editor', 'sub_editor'].includes(this.role)) throw new ForbiddenException('Only editors can update published stories');
    await Promise.all([this.assertCategory(data.categoryId), this.assertDistrict(data.districtId), this.assertImage(data.imageId), this.assertMobileImage(data.mobileImageId)]);
    if (data.authorId) await this.assertAuthor(data.authorId);
    await this.saveRevision(article);
    const nextPublished = data.publishedAt ? new Date(data.publishedAt) : article.publishedAt;
    let status: ArticleStatus = data.status;
    if (data.status === 'published' && nextPublished && nextPublished > new Date()) status = 'scheduled';
    if (data.status === 'published' && !['tenant_admin', 'editor', 'sub_editor'].includes(this.role)) throw new ForbiddenException('Only editors can publish');
    article.titleTe = data.titleTe;
    article.titleEn = data.titleEn ?? null;
    article.slug = await this.common.uniqueArticleSlug(data.titleTe, data.slug || article.slug, article.id);
    article.summaryTe = data.summaryTe ?? null;
    article.summaryEn = data.summaryEn ?? null;
    article.shortSummaryTe = data.shortSummaryTe ?? null;
    article.bodyTe = cleanBody(data.bodyTe);
    article.bodyEn = data.bodyEn ? cleanBody(data.bodyEn) : null;
    article.categoryId = data.categoryId;
    article.districtId = data.districtId ?? null;
    article.authorId = data.authorId ?? article.authorId;
    article.imageId = data.imageId ?? null;
    article.mobileImageId = data.mobileImageId ?? null;
    article.imageCaption = data.imageCaption ?? null;
    article.imageCredit = data.imageCredit ?? null;
    article.status = status;
    article.isBreaking = data.isBreaking;
    article.sendPush = data.sendPush;
    article.publishedAt = status === 'published' ? (nextPublished ?? new Date()) : (status === 'scheduled' ? null : article.publishedAt);
    article.scheduledAt = status === 'scheduled' ? nextPublished : null;
    article.seoTitle = data.seoTitle ?? null;
    article.seoDescription = data.seoDescription ?? null;
    article.canonicalUrl = data.canonicalUrl ?? null;
    article.allowComments = data.allowComments;
    article.isPremium = data.isPremium;
    if (data.contentLanguage) article.contentLanguage = data.contentLanguage;
    article.readingMinutes = readingMinutes(data.bodyTe);
    article.updatedBy = this.userId;
    article.revision += 1;
    await this.articles.save(article);
    await this.syncTags(article.id, data.tags);
    await this.audit.record('article.update', 'article', article.id, { status: article.status });
    await this.revalidate.tags(['articles', 'article:' + article.id, 'category:' + article.categoryId, 'home']);
    if (!wasPublished && article.status === 'published') {
      await this.notifyPublished(article);
      if (article.sendPush) { article.sendPush = false; await this.articles.save(article); }
    }
    return this.get(article.id);
  }

  async publish(id: string): Promise<{ ok: boolean }> {
    const article = await this.articles.findOne({ where: { id, tenantId: this.tenantId } });
    if (!article) throw new NotFoundException('Article not found');
    if (this.role === 'reporter') throw new ForbiddenException('Only editors can publish');
    article.status = 'published';
    article.publishedAt = new Date();
    article.scheduledAt = null;
    article.updatedBy = this.userId;
    await this.articles.save(article);
    await this.audit.record('article.publish', 'article', article.id, {});
    await this.revalidate.tags(['articles', 'article:' + article.id, 'category:' + article.categoryId, 'home']);
    if (article.sendPush) {
      await this.notifyPublished({ ...article, status: 'published' } as Article);
      article.sendPush = false;
      await this.articles.save(article);
    }
    return { ok: true };
  }

  async unpublish(id: string): Promise<{ ok: boolean }> {
    const article = await this.articles.findOne({ where: { id, tenantId: this.tenantId } });
    if (!article) throw new NotFoundException('Article not found');
    article.status = 'draft';
    article.publishedAt = null;
    await this.articles.save(article);
    await this.audit.record('article.unpublish', 'article', article.id, {});
    await this.revalidate.tags(['articles', 'article:' + article.id, 'category:' + article.categoryId, 'home']);
    return { ok: true };
  }

  async remove(id: string): Promise<{ ok: boolean }> {
    const article = await this.articles.findOne({ where: { id, tenantId: this.tenantId } });
    if (!article) throw new NotFoundException('Article not found');
    if (this.role === 'reporter' && article.authorId !== this.userId) throw new ForbiddenException('You can only delete your own drafts');
    if (this.role === 'reporter' && article.status === 'published') throw new ForbiddenException('Ask an editor to archive this story');
    article.status = 'archived';
    article.publishedAt = null;
    await this.articles.save(article);
    await this.audit.record('article.archive', 'article', article.id, {});
    await this.revalidate.tags(['articles', 'article:' + article.id, 'home']);
    return { ok: true };
  }

  async bulk(ids: string[], action: 'publish' | 'archive' | 'delete') {
    if (!ids.length) throw new BadRequestException('Select at least one article');
    const found = await this.articles.find({ where: { tenantId: this.tenantId, id: In(ids) } });
    for (const article of found) {
      if (this.role === 'reporter' && article.authorId !== this.userId) continue;
      if (action === 'publish') { article.status = 'published'; article.publishedAt = new Date(); }
      if (action === 'archive') { article.status = 'archived'; article.publishedAt = null; }
      if (action === 'delete') { article.status = 'archived'; article.publishedAt = null; }
      await this.articles.save(article);
    }
    await this.audit.record('article.bulk', 'article', undefined, { action, count: found.length });
    await this.revalidate.tags(['articles', 'home']);
    return { ok: true, count: found.length };
  }

  async restoreRevision(articleId: string, revisionId: string) {
    const revision = await this.revisions.findOne({ where: { id: revisionId, tenantId: this.tenantId, articleId } });
    const article = await this.articles.findOne({ where: { id: articleId, tenantId: this.tenantId } });
    if (!revision || !article) throw new NotFoundException('Revision not found');
    if (this.role === 'reporter' && article.authorId !== this.userId) throw new ForbiddenException('Not your story');
    const snapshot = revision.snapshot as Record<string, string>;
    article.titleTe = snapshot.titleTe;
    article.titleEn = snapshot.titleEn ?? null;
    article.summaryTe = snapshot.summaryTe ?? null;
    article.bodyTe = snapshot.bodyTe;
    article.bodyEn = snapshot.bodyEn ?? null;
    article.seoTitle = snapshot.seoTitle ?? null;
    article.seoDescription = snapshot.seoDescription ?? null;
    article.revision += 1;
    await this.articles.save(article);
    await this.audit.record('article.revision.restore', 'article', article.id, { revision: revision.revision });
    return this.get(article.id);
  }

  async dashboard() {
    const tenantId = this.tenantId;
    const [articles, drafts, review, scheduled, published, comments, pendingComments, users, subscribers, media, viewsTotal, viewsToday, monthCount] = await Promise.all([
      this.articles.count({ where: { tenantId } }),
      this.articles.count({ where: { tenantId, status: 'draft' } }),
      this.articles.count({ where: { tenantId, status: 'review' } }),
      this.articles.count({ where: { tenantId, status: 'scheduled' } }),
      this.articles.count({ where: { tenantId, status: 'published' } }),
      this.dataSource.query("SELECT COUNT(*) c FROM comments WHERE tenant_id = ?", [tenantId]),
      this.dataSource.query("SELECT COUNT(*) c FROM comments WHERE tenant_id = ? AND status = 'pending'", [tenantId]),
      this.dataSource.query('SELECT COUNT(*) c FROM users WHERE tenant_id = ?', [tenantId]),
      this.dataSource.query('SELECT COUNT(*) c FROM newsletter_subscribers WHERE tenant_id = ? AND is_active = 1', [tenantId]),
      this.dataSource.query('SELECT COUNT(*) c FROM media WHERE tenant_id = ?', [tenantId]),
      this.dataSource.query('SELECT COUNT(*) c FROM article_views WHERE tenant_id = ?', [tenantId]),
      this.dataSource.query('SELECT COUNT(*) c FROM article_views WHERE tenant_id = ? AND viewed_at >= UTC_DATE()', [tenantId]),
      this.dataSource.query("SELECT COUNT(*) c FROM articles WHERE tenant_id = ? AND created_at >= DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-01')", [tenantId]),
    ]);
    const top = await this.dataSource.query('SELECT id, title_te AS titleTe, views, slug FROM articles WHERE tenant_id = ? AND status = ? ORDER BY views DESC LIMIT 5', [tenantId, 'published']);
    const recent = await this.dataSource.query('SELECT id, title_te AS titleTe, status, updated_at AS updatedAt, views FROM articles WHERE tenant_id = ? ORDER BY updated_at DESC LIMIT 8', [tenantId]);
    const pending = await this.dataSource.query("SELECT id, title_te AS titleTe, status FROM articles WHERE tenant_id = ? AND status = 'review' ORDER BY updated_at ASC LIMIT 5", [tenantId]);
    const parseCount = (rows: Array<{ c: string | number }>): number => Number(rows[0]?.c ?? 0);
    return {
      stats: { articles, drafts, review, scheduled, published, pendingComments: parseCount(pendingComments), pendingTips: 0, pendingSpot: 0, monthArticles: Number(monthCount[0]?.c ?? 0), views30: Number(viewsTotal[0]?.c ?? 0) },
      counts: { articles, published, drafts, review, users: parseCount(users), comments: parseCount(comments), pendingComments: parseCount(pendingComments), subscribers: parseCount(subscribers), media: parseCount(media) },
      views: { total: parseCount(viewsTotal), today: parseCount(viewsToday) },
      recent,
      pending,
      topArticles: top,
    };
  }
}