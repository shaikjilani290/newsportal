import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import {
  Article, Category, District, Ad, EpaperEdition, EpaperPage, HomepageBlock, Menu, Media,
  NewsletterSubscriber, PushCampaign, StaticPage, Tenant, TenantDomain, Video, WebStory, Podcast,
  Cartoon, Horoscope, Gallery, Comment, SpotNews,
} from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { AppConfigService } from '../config/app-config.service';
import { STORAGE_SERVICE, type StorageService } from '../common/storage/storage.interface';
import { SEARCH_SERVICE, type SearchService } from '../common/search/search.interface';

function mediaJson(media: Media | null | undefined): Record<string, string> {
  if (!media) return {};
  if (media.variants && typeof media.variants === 'object') return media.variants as Record<string, string>;
  if (typeof media.variants === 'string') {
    try { return JSON.parse(media.variants) as Record<string, string>; } catch { return {}; }
  }
  return {};
}

@Injectable()
// Public read endpoints (tenant-scoped, no auth required).
export class PublicService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly context: TenantContextService,
    private readonly config: AppConfigService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject(SEARCH_SERVICE) private readonly search: SearchService,
    @InjectRepository(Article) private readonly articles: Repository<Article>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(District) private readonly districts: Repository<District>,
    @InjectRepository(Media) private readonly media: Repository<Media>,
    @InjectRepository(Menu) private readonly menus: Repository<Menu>,
    @InjectRepository(HomepageBlock) private readonly blocks: Repository<HomepageBlock>,
    @InjectRepository(Ad) private readonly ads: Repository<Ad>,
    @InjectRepository(EpaperEdition) private readonly editions: Repository<EpaperEdition>,
    @InjectRepository(EpaperPage) private readonly pages: Repository<EpaperPage>,
    @InjectRepository(NewsletterSubscriber) private readonly newsletter: Repository<NewsletterSubscriber>,
    @InjectRepository(StaticPage) private readonly staticPages: Repository<StaticPage>,
    @InjectRepository(PushCampaign) private readonly pushes: Repository<PushCampaign>,
    @InjectRepository(Video) private readonly videos: Repository<Video>,
    @InjectRepository(WebStory) private readonly stories: Repository<WebStory>,
    @InjectRepository(Podcast) private readonly podcasts: Repository<Podcast>,
    @InjectRepository(Cartoon) private readonly cartoons: Repository<Cartoon>,
    @InjectRepository(Horoscope) private readonly horoscopes: Repository<Horoscope>,
    @InjectRepository(Gallery) private readonly galleries: Repository<Gallery>,
    @InjectRepository(Comment) private readonly comments: Repository<Comment>,
    @InjectRepository(SpotNews) private readonly spotRepo: Repository<SpotNews>,
  ) {}

  private readonly pwaIconCache = new Map<string, Buffer>();

  tenant(): Tenant {
    return this.context.getTenant();
  }

  private mediaUrl(key: string | null | undefined): string | null {
    if (!key) return null;
    return this.storage.publicUrl(key);
  }

  mediaView(media: Media | null | undefined) {
    if (!media) return null;
    const variants = mediaJson(media);
    const urls = Object.fromEntries(Object.entries(variants).map(([name, key]) => [name, this.mediaUrl(key)]));
    return {
      id: media.id,
      url: this.mediaUrl(media.key),
      variants: urls,
      width: media.width,
      height: media.height,
      alt: media.alt,
      caption: media.caption,
      credit: media.credit,
      focalX: Number(media.focalX),
      focalY: Number(media.focalY),
    };
  }

  async getMediaMany(ids: Array<string | null | undefined>): Promise<Map<string, Media>> {
    const clean = [...new Set(ids.filter((id): id is string => Boolean(id)))];
    if (!clean.length) return new Map();
    const rows = await this.media.createQueryBuilder('m').where('m.tenant_id = :tenantId', { tenantId: this.tenant().id }).andWhere('m.id IN (:...ids)', { ids: clean }).getMany();
    return new Map(rows.map((row) => [row.id, row]));
  }

  private siteBase(tenant: Tenant): string {
    const host = tenant.primaryDomain || tenant.slug + '.' + this.config.value.PLATFORM_DOMAIN;
    const port = this.config.value.NODE_ENV === 'production' ? '' : ':' + (new URL(this.config.value.WEB_URL).port || '3000');
    return (this.config.value.NODE_ENV === 'production' ? 'https://' : 'http://') + host + port;
  }

  siteUrl(path: string): string {
    return this.siteBase(this.tenant()) + (path.startsWith('/') ? path : '/' + path);
  }

  async articleSummaries(options: {
    categorySlug?: string; categorySlugs?: string[]; districtSlug?: string; tagSlug?: string; authorId?: string;
    q?: string; page?: number; pageSize?: number; sort?: 'latest' | 'popular';
    breaking?: boolean; ids?: string[]; categoryId?: string;
  }): Promise<{ items: unknown[]; total: number; page: number; pageSize: number; totalPages: number }> {
    const tenantId = this.tenant().id;
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 12));
    const params: unknown[] = [tenantId];
    let joins = ' JOIN categories c ON c.id = a.category_id AND c.tenant_id = a.tenant_id ' +
      ' LEFT JOIN districts d ON d.id = a.district_id AND d.tenant_id = a.tenant_id ' +
      ' LEFT JOIN media m ON m.id = a.image_id AND m.tenant_id = a.tenant_id ' +
      ' LEFT JOIN media mm ON mm.id = a.mobile_image_id AND mm.tenant_id = a.tenant_id ';
    let where = 'a.tenant_id = ? AND a.status = ? AND a.published_at IS NOT NULL AND a.published_at <= NOW()';
    params.push('published');
    if (options.categorySlug) { where += ' AND c.slug = ?'; params.push(options.categorySlug); }
    if (options.categorySlugs?.length) { where += ' AND c.slug IN (' + options.categorySlugs.map(() => '?').join(',') + ')'; params.push(...options.categorySlugs); }
    if (options.categoryId) { where += ' AND a.category_id = ?'; params.push(options.categoryId); }
    if (options.districtSlug) { where += ' AND d.slug = ?'; params.push(options.districtSlug); }
    if (options.authorId) { where += ' AND a.author_id = ?'; params.push(options.authorId); }
    if (options.breaking) { where += ' AND a.is_breaking = 1'; }
    if (options.ids?.length) { where += ' AND a.id IN (' + options.ids.map(() => '?').join(',') + ')'; params.push(...options.ids); }
    if (options.tagSlug) {
      joins += ' JOIN article_tags at ON at.article_id = a.id AND at.tenant_id = a.tenant_id JOIN tags t ON t.id = at.tag_id AND t.tenant_id = a.tenant_id ';
      where += ' AND t.slug = ?'; params.push(options.tagSlug);
    }
    if (options.q) { where += ' AND (a.title_te LIKE ? OR a.title_en LIKE ? OR a.summary_te LIKE ?)'; const like = '%' + options.q + '%'; params.push(like, like, like); }
    let order = 'a.published_at DESC';
    if (options.sort === 'popular') {
      joins += ' LEFT JOIN (SELECT article_id, COUNT(*) AS c FROM article_views WHERE tenant_id = ? AND viewed_at >= UTC_TIMESTAMP() - INTERVAL 24 HOUR GROUP BY article_id) av ON av.article_id = a.id ';
      params.unshift(tenantId);
      order = 'COALESCE(av.c,0) DESC, a.published_at DESC';
    }
    const popularity = options.sort === 'popular' ? ', COALESCE(av.c, 0) AS popularity' : '';
  const countParams = [...params];
    const totalRows = await this.dataSource.query(
      'SELECT COUNT(DISTINCT a.id) AS total FROM articles a ' + joins + ' WHERE ' + where,
      countParams,
    );
    const total = Number(totalRows[0]?.total ?? 0);
    const rows = await this.dataSource.query(
      'SELECT DISTINCT a.id, a.title_te, a.title_en, a.slug, a.summary_te, a.summary_en, a.short_summary_te, a.image_id, a.mobile_image_id, a.image_caption, a.image_credit, a.published_at, a.updated_at, a.is_breaking, a.is_premium, a.views, a.reading_minutes, a.allow_comments, c.slug AS category_slug, c.name_te AS category_name_te, c.name_en AS category_name_en, c.color AS category_color, d.slug AS district_slug, d.name AS district_name, m.`key` AS image_key, m.variants AS image_variants, m.width AS image_width, m.height AS image_height, m.alt AS image_alt, mm.`key` AS mobile_image_key, mm.variants AS mobile_image_variants, mm.width AS mobile_image_width, mm.height AS mobile_image_height, mm.alt AS mobile_image_alt' + popularity +
      ' FROM articles a ' + joins + ' WHERE ' + where + ' ORDER BY ' + order + ' LIMIT ? OFFSET ?',
      [...params, pageSize, (page - 1) * pageSize],
    );
    const items = (rows as Array<Record<string, unknown>>).map((row) => this.mapSummary(row));
    await this.attachMediaToSummaries(rows as Array<Record<string, unknown>>, items as Array<Record<string, unknown>>);
    return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  private mapSummary(row: Record<string, unknown>) {
    const base = this.siteBase(this.tenant());
    return {
      id: row.id,
      titleTe: row.title_te,
      titleEn: row.title_en,
      slug: row.slug,
      summaryTe: row.summary_te,
      summaryEn: row.summary_en,
      shortSummaryTe: row.short_summary_te ?? null,
      imageUrl: row.image_key ? this.mediaUrl(String(row.image_key)) : null,
      image: null as unknown,
      mobileImageUrl: row.mobile_image_key ? this.mediaUrl(String(row.mobile_image_key)) : null,
      mobileImage: null as unknown,
      category: row.category_slug ? { slug: row.category_slug, nameTe: row.category_name_te, nameEn: row.category_name_en, color: row.category_color } : null,
      district: row.district_slug ? { slug: row.district_slug, name: row.district_name } : null,
      publishedAt: row.published_at,
      updatedAt: row.updated_at,
      isBreaking: Boolean(row.is_breaking),
      isPremium: Boolean(row.is_premium),
      views: Number(row.views ?? 0),
      readingMinutes: Number(row.reading_minutes ?? 1),
      url: base + '/telugu-news/' + String(row.category_slug ?? 'news') + '/' + String(row.slug) + '-' + String(row.id),
    };
  }

  private async attachMediaToSummaries(rows: Array<Record<string, unknown>>, items: Array<Record<string, unknown>>): Promise<void> {
    const keys = [
      ...rows.map((r) => r.image_key),
      ...rows.map((r) => r.mobile_image_key),
    ].filter((k): k is string => Boolean(k));
    if (!keys.length) return;
    const mediaRows = await this.media.createQueryBuilder('m').where('m.tenant_id = :tenantId', { tenantId: this.tenant().id }).andWhere('m.key IN (:...keys)', { keys }).getMany();
    const byKey = new Map(mediaRows.map((m) => [m.key, m]));
    items.forEach((item, index) => {
      const key = rows[index]?.image_key as string | undefined;
      if (key && byKey.has(key)) {
        const view = this.mediaView(byKey.get(key));
        item.image = view;
        item.imageUrl = view?.url ?? item.imageUrl;
      }
      const mobileKey = rows[index]?.mobile_image_key as string | undefined;
      if (mobileKey && byKey.has(mobileKey)) {
        const mobileView = this.mediaView(byKey.get(mobileKey));
        item.mobileImage = mobileView;
        item.mobileImageUrl = mobileView?.url ?? item.mobileImageUrl;
      }
    });
  }

  async categoriesList(activeOnly = true) {
    const rows = await this.categories.find({ where: { tenantId: this.tenant().id, ...(activeOnly ? { isActive: true } : {}) }, order: { sortOrder: 'ASC' } });
    return rows.map((c) => ({ id: c.id, slug: c.slug, nameTe: c.nameTe, nameEn: c.nameEn, color: c.color, showInMenu: c.showInMenu, sortOrder: c.sortOrder }));
  }

  async districtsList(state?: string) {
    const rows = await this.districts.find({ where: { tenantId: this.tenant().id, isActive: true, ...(state ? { state } : {}) }, order: { state: 'ASC', sortOrder: 'ASC' } });
    return rows.map((d) => ({ id: d.id, slug: d.slug, name: d.name, state: d.state }));
  }

  async publicConfig() {
    const tenant = this.tenant();
    const [menus, categories, districts] = await Promise.all([
      this.menus.find({ where: { tenantId: tenant.id, isActive: true }, order: { name: 'ASC' } }),
      this.categoriesList(),
      this.districtsList(),
    ]);
    return {
      tenant: {
        id: tenant.id, slug: tenant.slug, name: tenant.name, primaryDomain: tenant.primaryDomain,
        status: tenant.status, planCode: tenant.planCode, branding: tenant.branding ?? {},
        settings: this.publicSettings(tenant), canonicalBase: this.siteBase(tenant),
      },
      menus: menus.map((menu) => ({ id: menu.id, name: menu.name, location: menu.location, items: menu.items })),
      categories,
      districts,
      locale: this.publicLocale(tenant),
      contentLanguage: this.contentLocale(tenant),
    };
  }

  publicLocale(tenant: Tenant): string {
    const settings = (tenant.settings ?? {}) as Record<string, unknown>;
    const value = tenant.publicLanguage || settings.publicLanguage || settings.language || 'te';
    return value === 'en' ? 'en' : 'te';
  }

  public contentLocale(tenant: Tenant): string {
    const settings = (tenant.settings ?? {}) as Record<string, unknown>;
    const value = tenant.contentLanguage || settings.contentLanguage || this.publicLocale(tenant);
    return value === 'en' ? 'en' : 'te';
  }

  private publicSettings(tenant: Tenant): Record<string, unknown> {
    const settings = (tenant.settings ?? {}) as Record<string, unknown>;
    const safe = { ...settings };
    delete safe.razorpayKeySecret;
    delete safe.revalidateSecret;
    delete safe.googleClientSecret;
    delete safe.vapidPrivateKey;
    return safe;
  }

  async resolveHostInfo(host: string): Promise<{ found: boolean; isPlatform: boolean; tenantId: string | null; slug: string | null; name: string | null }> {
    const clean = host.split(':')[0].toLowerCase().replace(/\.$/, '');
    // Local testing switch (see TenantResolverService.devDefaultSlug): loopback
    // hosts resolve to a tenant when DEV_DEFAULT_TENANT is explicitly set.
    if (clean === 'localhost' || clean === '127.0.0.1') {
      const devSlug = (process.env.DEV_DEFAULT_TENANT ?? '').trim().toLowerCase();
      if (/^[a-z0-9-]+$/.test(devSlug)) {
        const devTenant = await this.dataSource.getRepository(Tenant).findOne({ where: { slug: devSlug } });
        if (devTenant && !devTenant.deletedAt && ['active', 'trial', 'past_due'].includes(devTenant.status)) {
          return { found: true, isPlatform: false, tenantId: devTenant.id, slug: devTenant.slug, name: devTenant.name };
        }
      }
    }
    const platformHosts = [this.config.value.PLATFORM_HOST, 'www.' + this.config.value.PLATFORM_DOMAIN, this.config.value.PLATFORM_DOMAIN];
    if (platformHosts.includes(clean) || clean === 'localhost' || clean === '127.0.0.1') return { found: true, isPlatform: true, tenantId: null, slug: null, name: 'News Platform' };
    let tenant = await this.dataSource.getRepository(Tenant).findOne({ where: { primaryDomain: clean } });
    if (!tenant) {
      const domain = await this.dataSource.getRepository(TenantDomain).findOne({ where: { domain: clean } });
      const usable = domain && ['verified', 'provisioning', 'ssl_active'].includes(domain.status) && (!domain.expiresAt || domain.expiresAt.getTime() > Date.now());
      if (usable) tenant = await this.dataSource.getRepository(Tenant).findOne({ where: { id: domain.tenantId } });
    }
    if (!tenant && clean.endsWith('.' + this.config.value.PLATFORM_DOMAIN)) {
      const slug = clean.slice(0, -(this.config.value.PLATFORM_DOMAIN.length + 1));
      if (slug && !slug.includes('.')) tenant = await this.dataSource.getRepository(Tenant).findOne({ where: { slug } });
    }
    // Development convenience: `<slug>.localhost` is a secure context in modern
    // browsers, which lets the service worker and install prompt be exercised
    // locally over plain HTTP. Never enabled in production.
    if (!tenant && this.config.value.NODE_ENV !== 'production' && clean.endsWith('.localhost')) {
      const slug = clean.slice(0, -'.localhost'.length);
      if (slug && !slug.includes('.')) tenant = await this.dataSource.getRepository(Tenant).findOne({ where: { slug } });
    }
    if (!tenant || tenant.deletedAt || !['active', 'trial', 'past_due'].includes(tenant.status)) {
      return { found: false, isPlatform: false, tenantId: null, slug: null, name: null };
    }
    return { found: true, isPlatform: false, tenantId: tenant.id, slug: tenant.slug, name: tenant.name };
  }

  async home() {
    const tenant = this.tenant();
    const tenantId = tenant.id;
    const blocks = await this.blocks.find({ where: { tenantId, isActive: true }, order: { sortOrder: 'ASC' } });
    const now = new Date();
    // IDs only: the summaries are re-fetched below, so loading full entities
    // (including article bodies) here would transfer HTML we immediately throw
    // away.
    const breaking = await this.articles
      .createQueryBuilder('a')
      .select('a.id')
      .where('a.tenant_id = :tenantId AND a.status = :status AND a.is_breaking = 1', { tenantId, status: 'published' })
      .andWhere('a.published_at <= :now AND (a.published_at >= :since)', { now, since: new Date(now.getTime() - 24 * 3600 * 1000) })
      .orderBy('a.published_at', 'DESC')
      .take(10)
      .getMany();
    const summaryByIds = async (ids: string[]) => (await this.articleSummaries({ ids, pageSize: 20 })).items;
    const [breakingSummaries, latest, popular] = await Promise.all([
      summaryByIds(breaking.map((a) => a.id)),
      this.articleSummaries({ pageSize: 16, sort: 'latest' }),
      this.articleSummaries({ pageSize: 8, sort: 'popular' }),
    ]);
    const categories = await this.categoriesList();
    // Homepage category blocks are independent queries: run them together
    // instead of one round trip per block.
    const renderedBlocks = (await Promise.all(blocks.map(async (block) => {
      if (block.type === 'category' && block.categoryId) {
        const category = categories.find((c) => c.id === block.categoryId);
        if (!category) return null;
        const data = await this.articleSummaries({ categorySlug: category.slug, pageSize: 6, sort: 'latest' });
        return { id: block.id, type: block.type, titleTe: block.titleTe ?? category.nameTe, titleEn: block.titleEn ?? category.nameEn, category, articles: data.items, config: block.config ?? {} };
      }
      return null;
    }))).filter((block): block is NonNullable<typeof block> => block !== null);
    const [photoArticles, videos, stories, podcasts, cartoon, horoscope, ads, notifications] = await Promise.all([
      this.articleSummaries({ categorySlug: 'photo-gallery', pageSize: 8 }).then((r) => r.items),
      this.videos.find({ where: { tenantId, isPublished: true }, order: { createdAt: 'DESC' }, take: 4 }).then((rows) => rows.map((v) => ({ id: v.id, title: v.titleTe, source: v.source, url: v.sourceUrl, thumbnailUrl: this.mediaUrl(v.thumbnailKey) }))),
      this.stories.find({ where: { tenantId, isPublished: true }, order: { createdAt: 'DESC' }, take: 6 }).then((rows) => rows.map((s) => ({ id: s.id, title: s.titleTe, slug: s.slug, coverUrl: this.mediaUrl(s.coverImageKey) }))),
      this.podcasts.find({ where: { tenantId, isPublished: true }, order: { createdAt: 'DESC' }, take: 4 }).then((rows) => rows.map((p) => ({ id: p.id, title: p.titleTe, audioUrl: this.mediaUrl(p.audioKey), coverUrl: this.mediaUrl(p.coverKey) }))),
      this.cartoons.findOne({ where: { tenantId, isPublished: true }, order: { publishDate: 'DESC' } }).then((c) => c ? { id: c.id, title: c.titleTe, imageUrl: this.mediaUrl(c.imageKey), artist: c.artist, date: c.publishDate } : null),
      this.horoscopes.find({ where: { tenantId }, order: { date: 'DESC' }, take: 12 }).then((rows) => rows.map((h) => ({ sign: h.sign, text: h.textTe, date: h.date }))),
      this.ads.find({ where: { tenantId, isActive: true }, order: { createdAt: 'DESC' }, take: 6 }).then((rows) => rows.map((ad) => ({ id: ad.id, slot: ad.slot, type: ad.type, imageUrl: this.mediaUrl(ad.imageKey), targetUrl: ad.targetUrl, html: ad.type === 'html' ? ad.html : null, adsenseCode: ad.type === 'adsense' ? ad.adsenseCode : null }))),
      this.pushes.find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 15 }).then((rows) => rows.map((p) => ({ id: p.id, title: p.title, body: p.body, url: p.url, createdAt: p.createdAt }))),
    ]);
    const latestEpaper = await this.editions.findOne({ where: { tenantId, status: 'ready' }, order: { publishDate: 'DESC' } });
    return {
      tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug, branding: tenant.branding ?? {}, settings: this.publicSettings(tenant) },
      blocks: renderedBlocks,
      breaking: breakingSummaries,
      latest: latest.items,
      popular: popular.items,
      categories,
      photos: photoArticles,
      videos,
      stories,
      podcasts,
      cartoon,
      horoscope,
      ads,
      notifications,
      epaper: latestEpaper ? { id: latestEpaper.id, editionName: latestEpaper.editionName, publishDate: latestEpaper.publishDate, status: latestEpaper.status } : null,
      menu: await this.menus.findOne({ where: { tenantId, location: 'header', isActive: true } }),
    };
  }

  async articleDetail(id: string) {
    const tenantId = this.tenant().id;
    const article = await this.articles.findOne({ where: { id, tenantId } });
    if (!article || article.status !== 'published' || !article.publishedAt || article.publishedAt > new Date()) throw new NotFoundException('Article not found');
    const [category, district, author, image, mobileImage, tagRows, related, mediaMap] = await Promise.all([
      this.categories.findOne({ where: { id: article.categoryId, tenantId } }),
      article.districtId ? this.districts.findOne({ where: { id: article.districtId, tenantId } }) : null,
      this.dataSource.query('SELECT id, name, avatar_key FROM users WHERE id = ? AND tenant_id = ? LIMIT 1', [article.authorId, tenantId]),
      article.imageId ? this.media.findOne({ where: { id: article.imageId, tenantId } }) : null,
      article.mobileImageId ? this.media.findOne({ where: { id: article.mobileImageId, tenantId } }) : null,
      this.dataSource.query('SELECT t.slug, t.name FROM article_tags at JOIN tags t ON t.id = at.tag_id AND t.tenant_id = at.tenant_id WHERE at.tenant_id = ? AND at.article_id = ? ORDER BY t.name', [tenantId, article.id]),
      this.articleSummaries({ categoryId: article.categoryId, pageSize: 5 }),
      this.getMediaMany([article.imageId, article.mobileImageId]),
    ]);
    const relatedItems = (related.items as Array<{ id: string }>).filter((item) => item.id !== article.id).slice(0, 4);
    const authorRow = (author as Array<{ id: string; name: string; avatar_key: string | null }>)[0] ?? null;
    const categoryView = category ? { id: category.id, slug: category.slug, nameTe: category.nameTe, nameEn: category.nameEn } : null;
    const path = '/telugu-news/' + (category?.slug ?? 'news') + '/' + article.slug + '-' + article.id;
    return {
      id: article.id,
      titleTe: article.titleTe,
      titleEn: article.titleEn,
      slug: article.slug,
      summaryTe: article.summaryTe,
      summaryEn: article.summaryEn,
      shortSummaryTe: article.shortSummaryTe ?? null,
      bodyTe: article.bodyTe,
      bodyEn: article.bodyEn,
      category: categoryView,
      district: district ? { id: district.id, slug: district.slug, name: district.name } : null,
      author: authorRow ? { id: authorRow.id, name: authorRow.name, avatarUrl: this.mediaUrl(authorRow.avatar_key) } : null,
      image: image ? this.mediaView(image) : (mediaMap.get(article.imageId ?? '') ? this.mediaView(mediaMap.get(article.imageId ?? '')) : null),
      mobileImage: mobileImage ? this.mediaView(mobileImage) : (mediaMap.get(article.mobileImageId ?? '') ? this.mediaView(mediaMap.get(article.mobileImageId ?? '')) : null),
      imageUrl: image ? this.mediaView(image)?.url ?? null : null,
      imageCaption: article.imageCaption,
      imageCredit: article.imageCredit,
      publishedAt: article.publishedAt,
      updatedAt: article.updatedAt,
      readingMinutes: article.readingMinutes,
      views: article.views,
      isBreaking: article.isBreaking,
      isPremium: article.isPremium,
      allowComments: article.allowComments,
      tags: (tagRows as Array<{ slug: string; name: string }>).map((t) => ({ slug: t.slug, name: t.name })),
      related: relatedItems,
      readNext: (await this.articleSummaries({ pageSize: 4 })).items,
      comments: article.allowComments ? await this.comments.find({ where: { tenantId, articleId: article.id, status: 'approved' }, order: { createdAt: 'DESC' }, take: 50 }) : [],
      url: this.siteBase(this.tenant()) + path,
      canonical: article.canonicalUrl || this.siteBase(this.tenant()) + path,
      seo: {
        title: article.seoTitle || article.titleTe,
        description: article.seoDescription || (article.summaryTe ?? '').replace(/<[^>]+>/g, '').slice(0, 160),
      },
      jsonLd: {
        '@context': 'https://schema.org', '@type': 'NewsArticle',
        headline: article.titleTe,
        description: article.seoDescription || article.summaryTe,
        datePublished: article.publishedAt.toISOString(),
        dateModified: article.updatedAt.toISOString(),
        mainEntityOfPage: this.siteBase(this.tenant()) + path,
        author: { '@type': 'Person', name: authorRow?.name ?? this.tenant().name },
        publisher: { '@type': 'Organization', name: this.tenant().name },
        image: image ? [this.mediaView(image)?.url].filter(Boolean) : [],
      },
    };
  }

  async recordView(id: string, ip?: string, userAgent?: string): Promise<void> {
    const tenantId = this.tenant().id;
    const exists = await this.articles.findOne({ where: { id, tenantId, status: 'published' } });
    if (!exists) return;
    const hash = (value: string) => createHash('sha256').update(value).digest('hex');
    await this.dataSource.query('INSERT INTO article_views (id, tenant_id, article_id, viewed_at, session_hash, ip_hash) VALUES (UUID(), ?, ?, UTC_TIMESTAMP(), ?, ?)', [tenantId, id, hash(ip + ':' + (userAgent ?? '') + ':' + new Date().toISOString().slice(0, 13)), ip ? hash(ip) : null]);
    await this.articles.increment({ id, tenantId }, 'views', 1);
  }

  async searchArticles(q: string, page = 1, pageSize = 12) {
    if (!q.trim()) return { items: [], total: 0, page, pageSize, totalPages: 1 };
    const hits = await this.search.search(this.tenant().id, q, { limit: pageSize, offset: (page - 1) * pageSize });
    if (!hits.length) {
      const fallback = await this.articleSummaries({ q, page, pageSize });
      return fallback;
    }
    const result = await this.articleSummaries({ ids: hits.map((h) => h.id), pageSize: 50 });
    const map = new Map((result.items as Array<{ id: string }>).map((item) => [item.id, item]));
    const ordered = hits.map((h) => map.get(h.id)).filter(Boolean);
    return { items: ordered, total: ordered.length, page, pageSize, totalPages: 1 };
  }

  async adsFor(slot?: string) {
    const rows = await this.ads.find({ where: { tenantId: this.tenant().id, isActive: true, ...(slot ? { slot } : {}) }, order: { createdAt: 'DESC' } });
    return rows.map((ad) => ({ id: ad.id, slot: ad.slot, type: ad.type, imageUrl: this.mediaUrl(ad.imageKey), targetUrl: ad.targetUrl, html: ad.type === 'html' ? ad.html : null, adsenseCode: ad.type === 'adsense' ? ad.adsenseCode : null }));
  }

  async page(slug: string) {
    const page = await this.staticPages.findOne({ where: { tenantId: this.tenant().id, slug, isPublished: true } });
    if (!page) throw new NotFoundException('Page not found');
    return page;
  }

  async newsletterSignup(email: string, name?: string) {
    const tenantId = this.tenant().id;
    const existing = await this.newsletter.findOne({ where: { tenantId, email } });
    if (existing) {
      if (!existing.isActive) await this.newsletter.update(existing.id, { isActive: true });
      return { message: 'You are already subscribed.' };
    }
    await this.newsletter.save(this.newsletter.create({ tenantId, email, name: name ?? null }));
    return { message: 'Subscription confirmed.' };
  }

  async submitComment(input: { articleId: string; body: string; parentId?: string | null; authorName?: string }, userId: string | null, ip?: string) {
    const tenantId = this.tenant().id;
    const article = await this.articles.findOne({ where: { id: input.articleId, tenantId, status: 'published' } });
    if (!article) throw new NotFoundException('Article not found');
    if (!article.allowComments) throw new NotFoundException('Comments are disabled');
    const saved = await this.comments.save(this.comments.create({
      tenantId, articleId: input.articleId, userId, parentId: input.parentId ?? null,
      body: input.body.replace(/<[^>]+>/g, '').slice(0, 2000), authorName: input.authorName ?? null,
      status: 'pending', ip: ip ?? null,
    }));
    return { id: saved.id, message: 'Your comment has been submitted for moderation.' };
  }

  async domainsForHost(host: string) {
    const row = await this.dataSource.getRepository(TenantDomain).findOne({ where: { domain: host } });
    if (!row) return null;
    const tenant = await this.dataSource.getRepository(Tenant).findOne({ where: { id: row.tenantId } });
    if (!tenant) return null;
    return { domain: row.domain, isPrimary: row.isPrimary, status: row.status, primaryDomain: tenant.primaryDomain, slug: tenant.slug };
  }

  async domainsList() {
    return this.dataSource.getRepository(TenantDomain).find({ where: { tenantId: this.tenant().id }, order: { isPrimary: 'DESC', createdAt: 'ASC' } });
  }

  /**
   * Mobile feed: a single tenant-scoped query that returns enough metadata for
   * the swipe feed (short summary + mobile cover) without leaking other tenants.
   */
  async mobileFeed(options: {
    page?: number; pageSize?: number; category?: string; categories?: string[]; district?: string;
    state?: string; q?: string; mode?: 'for-you' | 'latest' | 'trending' | 'breaking';
  }): Promise<{ items: unknown[]; total: number; page: number; pageSize: number; totalPages: number; mode: string }> {
    const tenantId = this.tenant().id;
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.min(30, Math.max(1, options.pageSize ?? 10));
    const mode = options.mode ?? 'for-you';
    const params: unknown[] = [tenantId];
    let joins = ' JOIN categories c ON c.id = a.category_id AND c.tenant_id = a.tenant_id ' +
      ' LEFT JOIN districts d ON d.id = a.district_id AND d.tenant_id = a.tenant_id ' +
      ' LEFT JOIN media m ON m.id = a.image_id AND m.tenant_id = a.tenant_id ' +
      ' LEFT JOIN media mm ON mm.id = a.mobile_image_id AND mm.tenant_id = a.tenant_id ';
    let where = 'a.tenant_id = ? AND a.status = ? AND a.published_at IS NOT NULL AND a.published_at <= NOW()';
    params.push('published');
    const categories = (options.categories ?? []).map((c) => c.trim()).filter(Boolean).slice(0, 20);
    if (options.category) { where += ' AND c.slug = ?'; params.push(options.category); }
    else if (categories.length) { where += ' AND c.slug IN (' + categories.map(() => '?').join(',') + ')'; params.push(...categories); }
    if (options.district) { where += ' AND d.slug = ?'; params.push(options.district); }
    else if (options.state) { where += ' AND d.state = ?'; params.push(options.state); }
    if (mode === 'breaking') where += ' AND a.is_breaking = 1';
    if (options.q) { where += ' AND (a.title_te LIKE ? OR a.title_en LIKE ? OR a.short_summary_te LIKE ? OR a.summary_te LIKE ?)'; const like = '%' + options.q + '%'; params.push(like, like, like, like); }
    let order = 'a.published_at DESC';
    let popularity = '';
    if (mode === 'trending') {
      joins += ' LEFT JOIN (SELECT article_id, COUNT(*) AS c FROM article_views WHERE tenant_id = ? AND viewed_at >= UTC_TIMESTAMP() - INTERVAL 72 HOUR GROUP BY article_id) av ON av.article_id = a.id ';
      params.unshift(tenantId);
      order = 'COALESCE(av.c, 0) DESC, a.is_breaking DESC, a.published_at DESC';
      popularity = ', COALESCE(av.c, 0) AS popularity';
    } else if (mode === 'for-you' || mode === 'breaking') {
      order = 'a.is_breaking DESC, a.published_at DESC';
    }
    const totalRows = await this.dataSource.query(
      'SELECT COUNT(DISTINCT a.id) AS total FROM articles a ' + joins + ' WHERE ' + where,
      params,
    );
    const total = Number(totalRows[0]?.total ?? 0);
    const rows = await this.dataSource.query(
      'SELECT DISTINCT a.id, a.title_te, a.title_en, a.slug, a.summary_te, a.summary_en, a.short_summary_te, a.image_id, a.mobile_image_id, a.image_caption, a.image_credit, a.published_at, a.updated_at, a.is_breaking, a.is_premium, a.views, a.reading_minutes, c.slug AS category_slug, c.name_te AS category_name_te, c.name_en AS category_name_en, c.color AS category_color, d.slug AS district_slug, d.name AS district_name, d.state AS district_state, m.`key` AS image_key, mm.`key` AS mobile_image_key' + popularity +
      ' FROM articles a ' + joins + ' WHERE ' + where + ' ORDER BY ' + order + ' LIMIT ? OFFSET ?',
      [...params, pageSize, (page - 1) * pageSize],
    ) as Array<Record<string, unknown>>;
    const items = rows.map((row) => {
      const base = this.siteBase(this.tenant());
      const mobileUrl = row.mobile_image_key ? this.mediaUrl(String(row.mobile_image_key)) : null;
      return {
        ...this.mapSummary(row),
        shortSummaryTe: (row.short_summary_te as string | null) ?? null,
        mobileImageUrl: mobileUrl,
        district: row.district_slug ? { slug: row.district_slug, name: row.district_name, state: row.district_state ?? null } : null,
        url: base + '/telugu-news/' + String(row.category_slug ?? 'news') + '/' + String(row.slug) + '-' + String(row.id),
      };
    });
    await this.attachMediaToSummaries(rows, items as Array<Record<string, unknown>>);
    return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)), mode };
  }

  /**
   * Public short-news feed. Returns a stable, display-ready shape (joined
   * category/district names and media URLs) so the web page never has to
   * guess raw entity fields.
   */
  async spotNews(): Promise<{ items: unknown[] }> {
    const tenantId = this.tenant().id;
    const rows = await this.spotRepo
      .createQueryBuilder('s')
      .where('s.tenant_id = :tenantId AND s.status = :status', { tenantId, status: 'published' })
      .andWhere('(s.published_at IS NULL OR s.published_at <= NOW())')
      .andWhere('(s.expires_at IS NULL OR s.expires_at > NOW())')
      .orderBy('s.is_breaking', 'DESC')
      .addOrderBy('s.published_at', 'DESC')
      .addOrderBy('s.created_at', 'DESC')
      .take(30)
      .getMany();
    if (!rows.length) return { items: [] };
    const [categories, districts, media] = await Promise.all([
      this.categories.find({ where: { tenantId } }),
      this.districts.find({ where: { tenantId } }),
      this.getMediaMany(rows.map((row) => row.imageId)),
    ]);
    const categoryById = new Map(categories.map((c) => [c.id, c]));
    const districtById = new Map(districts.map((d) => [d.id, d]));
    const items = rows.map((row) => {
      const category = categoryById.get(row.categoryId);
      const district = row.districtId ? districtById.get(row.districtId) : undefined;
      const image = media.get(row.imageId ?? '');
      const view = this.mediaView(image);
      return {
        id: row.id,
        headlineTe: row.headlineTe,
        summaryTe: row.summaryTe,
        imageUrl: view?.url ?? null,
        image: view,
        category: category ? { slug: category.slug, nameTe: category.nameTe, nameEn: category.nameEn, color: category.color } : null,
        district: district ? { slug: district.slug, name: district.name, state: district.state } : null,
        isBreaking: Boolean(row.isBreaking),
        publishedAt: row.publishedAt ?? row.createdAt,
        videoUrl: row.videoUrl ?? null,
        credit: row.credit ?? null,
      };
    });
    return { items };
  }

  /**
   * Tenant-branded PWA icon. Uses the uploaded branding icon/logo when
   * present, otherwise a deterministic brand-coloured tile with Latin
   * initials (ASCII only, so rendering never depends on Telugu shaping).
   */
  async pwaIcon(size: number, maskable = false): Promise<Buffer> {
    const tenant = this.tenant();
    const branding = (tenant.branding ?? {}) as Record<string, unknown>;
    const settings = (tenant.settings ?? {}) as Record<string, unknown>;
    const primary = this.hexColor(branding.primaryColor ?? settings.primaryColor, '#b91c1c');
    const accent = this.hexColor(branding.accentColor ?? settings.accentColor, '#f59e0b');
    const sourceKey = [branding.pwaIconKey, branding.logoKey, branding.faviconKey]
      .find((key): key is string => typeof key === 'string' && key.trim().length > 0) ?? '';
    const initials = this.pwaInitials(tenant, branding, settings);
    const cacheKey = [tenant.id, size, maskable ? 'm' : 'a', sourceKey, primary, accent, initials].join('|');
    const cached = this.pwaIconCache.get(cacheKey);
    if (cached) return cached;

    let output: Buffer | null = null;
    if (sourceKey) {
      try {
        const file = await this.storage.get(sourceKey);
        output = await sharp(file)
          .resize({ width: size, height: size, fit: maskable ? 'cover' : 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .png()
          .toBuffer();
      } catch {
        output = null;
      }
    }
    if (!output) {
      const esc = (value: string) => value.replace(/[<>&"']/g, '');
      const radius = maskable ? 0 : Math.round(size * 0.22);
      const fontSize = Math.round(size * (maskable ? 0.3 : 0.38));
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + primary + '"/><stop offset="1" stop-color="' + accent + '"/></linearGradient></defs>' +
        '<rect width="' + size + '" height="' + size + '" rx="' + radius + '" fill="url(#g)"/>' +
        '<text x="50%" y="50%" dy="0.35em" text-anchor="middle" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' + fontSize + '" letter-spacing="1">' + esc(initials) + '</text>' +
        '</svg>';
      output = await sharp(Buffer.from(svg)).png().toBuffer();
    }
    if (this.pwaIconCache.size > 200) this.pwaIconCache.clear();
    this.pwaIconCache.set(cacheKey, output);
    return output;
  }

  private hexColor(value: unknown, fallback: string): string {
    return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
  }

  private pwaInitials(tenant: Tenant, branding: Record<string, unknown>, settings: Record<string, unknown>): string {
    const preferred = [branding.pwaShortName, settings.siteNameEn, branding.shortName, tenant.name, tenant.slug];
    for (const candidate of preferred) {
      if (typeof candidate !== 'string') continue;
      const ascii = candidate.replace(/[^A-Za-z0-9\s]/g, ' ').trim();
      if (!ascii) continue;
      const words = ascii.split(/\s+/).filter(Boolean);
      const letters = words.length > 1 ? words.slice(0, 2).map((word) => word[0]).join('') : words[0].slice(0, 2);
      return letters.toUpperCase().slice(0, 2);
    }
    return 'NP';
  }
}