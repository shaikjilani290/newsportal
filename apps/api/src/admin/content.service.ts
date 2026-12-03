import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import sanitizeHtml from 'sanitize-html';
import {
  adSchema, homepageLayoutSchema, menuSchema, pageSchema, redirectSchema, spotNewsSchema,
} from '@news/shared';
import {
  Ad, Comment, HomepageBlock, Menu, NewsletterSubscriber, Redirect, SpotNews, StaticPage, Tip,
} from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { AuditService } from '../common/services/audit.service';
import { RevalidateService } from './revalidate.service';

const safePage = (html: string) => sanitizeHtml(html, {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2', 'figure', 'figcaption', 'iframe']),
  allowedAttributes: { a: ['href', 'name', 'target', 'rel'], img: ['src', 'alt', 'width', 'height', 'loading'], iframe: ['src', 'width', 'height', 'allowfullscreen', 'title'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'player.vimeo.com'],
});

@Injectable()
export class ContentService {
  constructor(
    private readonly context: TenantContextService,
    private readonly audit: AuditService,
    private readonly revalidate: RevalidateService,
    @InjectRepository(Menu) private readonly menuRepo: Repository<Menu>,
    @InjectRepository(HomepageBlock) private readonly blocks: Repository<HomepageBlock>,
    @InjectRepository(StaticPage) private readonly pageRepo: Repository<StaticPage>,
    @InjectRepository(Ad) private readonly adRepo: Repository<Ad>,
    @InjectRepository(Redirect) private readonly redirectRepo: Repository<Redirect>,
    @InjectRepository(NewsletterSubscriber) private readonly newsletter: Repository<NewsletterSubscriber>,
    @InjectRepository(Comment) private readonly commentRepo: Repository<Comment>,
    @InjectRepository(Tip) private readonly tipRepo: Repository<Tip>,
    @InjectRepository(SpotNews) private readonly spotRepo: Repository<SpotNews>,
  ) {}

  private get tenantId(): string { return this.context.getOrThrow().tenantId as string; }

  async menus() { return this.menuRepo.find({ where: { tenantId: this.tenantId }, order: { location: 'ASC' } }); }

  async saveMenu(id: string | null, input: unknown) {
    const data = menuSchema.parse(input);
    let menu = id ? await this.menuRepo.findOne({ where: { id, tenantId: this.tenantId } }) : null;
    if (!menu) menu = this.menuRepo.create({ tenantId: this.tenantId, location: 'header', isActive: true, name: data.name, items: [] });
    menu.name = data.name;
    menu.items = data.items;
    await this.menuRepo.save(menu);
    await this.revalidate.tags(['menu', 'home']);
    return menu;
  }

  async deleteMenu(id: string) {
    await this.menuRepo.delete({ id, tenantId: this.tenantId });
    await this.revalidate.tags(['menu', 'home']);
    return { ok: true };
  }

  async layout() {
    const blocks = await this.blocks.find({ where: { tenantId: this.tenantId }, order: { sortOrder: 'ASC' } });
    return { blocks };
  }

  async saveLayout(input: unknown) {
    const data = homepageLayoutSchema.parse(input);
    const existing = await this.blocks.find({ where: { tenantId: this.tenantId } });
    const existingById = new Map(existing.map((b) => [b.id, b]));
    const saved: HomepageBlock[] = [];
    for (const block of data.blocks) {
      const entity = existingById.get((block as { id?: string }).id ?? '') ?? this.blocks.create({ tenantId: this.tenantId });
      Object.assign(entity, { type: block.type, titleTe: block.titleTe ?? null, titleEn: block.titleEn ?? null, categoryId: block.categoryId ?? null, sortOrder: block.sortOrder, isActive: block.isActive, config: block.config ?? {} });
      saved.push(await this.blocks.save(entity));
    }
    const keep = new Set(saved.map((b) => b.id));
    await this.blocks.delete({ tenantId: this.tenantId, id: In(existing.map((b) => b.id).filter((id) => !keep.has(id))) });
    await this.revalidate.tags(['home']);
    return { blocks: saved };
  }

  async pages() { return this.pageRepo.find({ where: { tenantId: this.tenantId }, order: { createdAt: 'ASC' } }); }

  async savePage(id: string | null, input: unknown) {
    const data = pageSchema.parse(input);
    let page = id ? await this.pageRepo.findOne({ where: { id, tenantId: this.tenantId } }) : null;
    if (!page) page = this.pageRepo.create({ tenantId: this.tenantId, slug: data.slug, titleTe: data.titleTe, bodyTe: '' });
    if (data.slug !== page.slug) {
      const dupe = await this.pageRepo.findOne({ where: { tenantId: this.tenantId, slug: data.slug } });
      if (dupe) throw new BadRequestException('A page with this slug already exists');
    }
    Object.assign(page, { slug: data.slug, titleTe: data.titleTe, titleEn: data.titleEn ?? null, bodyTe: safePage(data.bodyTe), bodyEn: data.bodyEn ? safePage(data.bodyEn) : null, isPublished: data.isPublished });
    await this.pageRepo.save(page);
    await this.audit.record('page.save', 'page', page.id, { slug: page.slug });
    await this.revalidate.tags(['page:' + page.slug]);
    return page;
  }

  async deletePage(id: string) {
    await this.pageRepo.delete({ id, tenantId: this.tenantId });
    return { ok: true };
  }

  async ads() { return this.adRepo.find({ where: { tenantId: this.tenantId }, order: { createdAt: 'DESC' } }); }

  async saveAd(id: string | null, input: unknown) {
    const data = adSchema.parse(input);
    let ad = id ? await this.adRepo.findOne({ where: { id, tenantId: this.tenantId } }) : null;
    if (!ad) ad = this.adRepo.create({ tenantId: this.tenantId });
    Object.assign(ad, {
      name: data.name, slot: data.slot, type: data.type, imageKey: data.imageKey ?? null, targetUrl: data.targetUrl ?? null,
      html: data.html ? sanitizeHtml(data.html, { allowedTags: ['a', 'img', 'div', 'span', 'p', 'strong', 'em'], allowedAttributes: { a: ['href', 'target', 'rel'], img: ['src', 'alt', 'width', 'height'], '*': ['class', 'style'] }, allowedSchemes: ['http', 'https'] }) : null,
      adsenseCode: data.adsenseCode ?? null, startsAt: data.startsAt ? new Date(data.startsAt) : null, endsAt: data.endsAt ? new Date(data.endsAt) : null, isActive: data.isActive,
    });
    await this.adRepo.save(ad);
    await this.audit.record('ad.save', 'ad', ad.id, { slot: ad.slot });
    await this.revalidate.tags(['ads', 'home']);
    return ad;
  }

  async deleteAd(id: string) {
    await this.adRepo.delete({ id, tenantId: this.tenantId });
    await this.revalidate.tags(['ads', 'home']);
    return { ok: true };
  }

  async redirects() { return this.redirectRepo.find({ where: { tenantId: this.tenantId }, order: { createdAt: 'DESC' } }); }

  async saveRedirect(id: string | null, input: unknown) {
    const data = redirectSchema.parse(input);
    let redirect = id ? await this.redirectRepo.findOne({ where: { id, tenantId: this.tenantId } }) : null;
    if (!redirect) redirect = this.redirectRepo.create({ tenantId: this.tenantId });
    Object.assign(redirect, { fromPath: data.fromPath, toPath: data.toPath, statusCode: data.statusCode, isActive: true });
    await this.redirectRepo.save(redirect);
    await this.revalidate.tags(['redirects']);
    return redirect;
  }

  async deleteRedirect(id: string) {
    await this.redirectRepo.delete({ id, tenantId: this.tenantId });
    return { ok: true };
  }

  async subscribers() { return this.newsletter.find({ where: { tenantId: this.tenantId }, order: { createdAt: 'DESC' }, take: 2000 }); }

  async subscribersCsv(): Promise<string> {
    const rows = await this.subscribers();
    const escape = (v: string) => '"' + v.replace(/"/g, '""') + '"';
    return 'email,name,subscribed_at,active\n' + rows.map((r) => [escape(r.email), escape(r.name ?? ''), r.createdAt.toISOString(), r.isActive ? 'yes' : 'no'].join(',')).join('\n');
  }

  async comments(status?: string) {
    return this.commentRepo.find({ where: { tenantId: this.tenantId, ...(status ? { status } : {}) }, order: { createdAt: 'DESC' }, take: 500 });
  }

  async moderateComment(id: string, status: 'approved' | 'rejected') {
    const comment = await this.commentRepo.findOne({ where: { id, tenantId: this.tenantId } });
    if (!comment) throw new NotFoundException('Comment not found');
    comment.status = status;
    await this.commentRepo.save(comment);
    await this.audit.record('comment.moderate', 'comment', id, { status });
    await this.revalidate.tags(['article:' + comment.articleId]);
    return comment;
  }

  async deleteComment(id: string) {
    await this.commentRepo.delete({ id, tenantId: this.tenantId });
    return { ok: true };
  }

  async tips(status?: string) {
    return this.tipRepo.find({ where: { tenantId: this.tenantId, ...(status ? { status } : {}) }, order: { createdAt: 'DESC' }, take: 500 });
  }

  async updateTip(id: string, status: 'pending' | 'reviewed' | 'archived') {
    const tip = await this.tipRepo.findOne({ where: { id, tenantId: this.tenantId } });
    if (!tip) throw new NotFoundException('Tip not found');
    tip.status = status;
    await this.tipRepo.save(tip);
    return tip;
  }

  async spotList(status?: string) {
    return this.spotRepo.find({ where: { tenantId: this.tenantId, ...(status ? { status } : {}) }, order: { createdAt: 'DESC' }, take: 300 });
  }

  async spotCreate(input: unknown) {
    const data = spotNewsSchema.parse(input);
    const ctx = this.context.getOrThrow();
    const userId = this.context.currentUser().id ?? '';
    const canPublish = ['tenant_admin', 'editor', 'sub_editor'].includes(ctx.role ?? '');
    const status = canPublish && data.publishNow ? 'published' : 'pending';
    const spot = await this.spotRepo.save(this.spotRepo.create({
      tenantId: this.tenantId, headlineTe: data.headlineTe, summaryTe: data.summaryTe, categoryId: data.categoryId,
      districtId: data.districtId ?? null, imageId: data.imageId ?? null, videoUrl: data.videoUrl ?? null,
      audioId: data.audioId ?? null, credit: data.credit ?? null, isBreaking: data.isBreaking, status,
      publishedAt: status === 'published' ? new Date() : null, createdBy: userId,
      approvedBy: status === 'published' ? userId : null, approvedAt: status === 'published' ? new Date() : null,
      expiresAt: new Date(Date.now() + 48 * 3600 * 1000),
    }));
    await this.audit.record('spot.create', 'spot_news', spot.id, { status });
    if (status === 'published') await this.revalidate.tags(['spot-news', 'home']);
    return spot;
  }

  async spotModerate(id: string, action: 'approve' | 'reject', reason?: string) {
    const spot = await this.spotRepo.findOne({ where: { id, tenantId: this.tenantId } });
    if (!spot) throw new NotFoundException('Spot news not found');
    if (action === 'approve') {
      spot.status = 'published'; spot.approvedBy = this.context.currentUser().id; spot.approvedAt = new Date(); spot.publishedAt = new Date(); spot.rejectionReason = null;
    } else {
      spot.status = 'rejected'; spot.rejectionReason = reason?.slice(0, 500) ?? 'Rejected by editor';
    }
    await this.spotRepo.save(spot);
    await this.audit.record('spot.' + action, 'spot_news', id, {});
    await this.revalidate.tags(['spot-news', 'home']);
    return spot;
  }
}