import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { pageSchema, menuSchema, adSchema, slugify } from '@news/shared';
import { Ad, Menu, StaticPage } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { AuditService } from '../common/services/audit.service';
import { sanitizeAdHtml, sanitizeAdsenseCode, sanitizePageHtml } from '../common/utils/sanitize';
import { RevalidateService } from './revalidate.service';

@Injectable()
export class SiteService {
  constructor(
    private readonly context: TenantContextService,
    private readonly audit: AuditService,
    private readonly revalidate: RevalidateService,
    @InjectRepository(StaticPage) private readonly pages: Repository<StaticPage>,
    @InjectRepository(Menu) private readonly menus: Repository<Menu>,
    @InjectRepository(Ad) private readonly ads: Repository<Ad>,
  ) {}

  private get tenantId(): string { return this.context.getOrThrow().tenantId as string; }

  listPages() { return this.pages.find({ where: { tenantId: this.tenantId }, order: { createdAt: 'DESC' } }); }

  async createPage(input: unknown) {
    const data = pageSchema.parse(input);
    const slug = slugify(data.slug || data.titleEn || data.titleTe);
    if (await this.pages.findOne({ where: { tenantId: this.tenantId, slug } })) throw new BadRequestException('A page with this slug already exists');
    const page = await this.pages.save(this.pages.create({ tenantId: this.tenantId, slug, titleTe: data.titleTe, titleEn: data.titleEn ?? null, bodyTe: sanitizePageHtml(data.bodyTe), bodyEn: data.bodyEn ? sanitizePageHtml(data.bodyEn) : null, isPublished: data.isPublished }));
    await this.audit.record('page.create', 'page', page.id, { slug });
    await this.revalidate.tags(['pages', 'page:' + slug]);
    return page;
  }

  async updatePage(id: string, input: unknown) {
    const data = pageSchema.partial().parse(input);
    const page = await this.pages.findOne({ where: { id, tenantId: this.tenantId } });
    if (!page) throw new NotFoundException('Page not found');
    if (data.slug && data.slug !== page.slug) {
      const slug = slugify(data.slug);
      if (await this.pages.findOne({ where: { tenantId: this.tenantId, slug } })) throw new BadRequestException('Slug already exists');
      page.slug = slug;
    }
    if (data.titleTe !== undefined) page.titleTe = data.titleTe;
    if (data.titleEn !== undefined) page.titleEn = data.titleEn ?? null;
    if (data.bodyTe !== undefined) page.bodyTe = sanitizePageHtml(data.bodyTe);
    if (data.bodyEn !== undefined) page.bodyEn = data.bodyEn ? sanitizePageHtml(data.bodyEn) : null;
    if (data.isPublished !== undefined) page.isPublished = data.isPublished;
    await this.pages.save(page);
    await this.audit.record('page.update', 'page', page.id, {});
    await this.revalidate.tags(['pages', 'page:' + page.slug]);
    return page;
  }

  async deletePage(id: string) {
    const page = await this.pages.findOne({ where: { id, tenantId: this.tenantId } });
    if (!page) throw new NotFoundException('Page not found');
    await this.pages.remove(page);
    await this.audit.record('page.delete', 'page', id, {});
    await this.revalidate.tags(['pages']);
    return { ok: true };
  }

  listMenus() { return this.menus.find({ where: { tenantId: this.tenantId }, order: { location: 'ASC' } }); }

  async upsertMenu(input: unknown, id?: string) {
    const data = menuSchema.parse(input);
    const extra = input as { location?: string; isActive?: boolean };
    const location = extra.location === 'footer' ? 'footer' : 'header';
    const isActive = extra.isActive !== false;
    let menu = id
      ? await this.menus.findOne({ where: { id, tenantId: this.tenantId } })
      : await this.menus.findOne({ where: { tenantId: this.tenantId, location } });
    if (!menu) menu = this.menus.create({ tenantId: this.tenantId, name: data.name, location, items: data.items, isActive });
    else { menu.name = data.name; menu.items = data.items; menu.isActive = isActive; if (!id) menu.location = location; }
    await this.menus.save(menu);
    await this.audit.record('menu.update', 'menu', menu.id, { location: menu.location });
    await this.revalidate.tags(['menus', 'home']);
    return menu;
  }

  async deleteMenu(id: string) {
    const menu = await this.menus.findOne({ where: { id, tenantId: this.tenantId } });
    if (!menu) throw new NotFoundException('Menu not found');
    await this.menus.remove(menu);
    await this.revalidate.tags(['menus', 'home']);
    return { ok: true };
  }

  async listAds() {
    return this.ads.find({ where: { tenantId: this.tenantId }, order: { createdAt: 'DESC' } });
  }

  async createAd(input: unknown) {
    const data = adSchema.parse(input);
    const ad = await this.ads.save(this.ads.create({
      tenantId: this.tenantId, name: data.name, slot: data.slot, type: data.type,
      imageKey: data.imageKey ?? null, targetUrl: data.targetUrl ?? null, html: data.html ? sanitizeAdHtml(data.html) : null,
      adsenseCode: data.adsenseCode ? sanitizeAdsenseCode(data.adsenseCode) : null,
      startsAt: data.startsAt ? new Date(data.startsAt) : null, endsAt: data.endsAt ? new Date(data.endsAt) : null, isActive: data.isActive,
    }));
    await this.audit.record('ad.create', 'ad', ad.id, { slot: ad.slot });
    await this.revalidate.tags(['ads', 'home']);
    return ad;
  }

  async updateAd(id: string, input: unknown) {
    const data = adSchema.partial().parse(input);
    const ad = await this.ads.findOne({ where: { id, tenantId: this.tenantId } });
    if (!ad) throw new NotFoundException('Ad not found');
    Object.assign(ad, {
      ...(data.name !== undefined ? { name: data.name } : {}), ...(data.slot !== undefined ? { slot: data.slot } : {}),
      ...(data.type !== undefined ? { type: data.type } : {}), ...(data.imageKey !== undefined ? { imageKey: data.imageKey ?? null } : {}),
      ...(data.targetUrl !== undefined ? { targetUrl: data.targetUrl ?? null } : {}), ...(data.html !== undefined ? { html: data.html ? sanitizeAdHtml(data.html) : null } : {}),
      ...(data.adsenseCode !== undefined ? { adsenseCode: data.adsenseCode ? sanitizeAdsenseCode(data.adsenseCode) : null } : {}),
      ...(data.startsAt !== undefined ? { startsAt: data.startsAt ? new Date(data.startsAt) : null } : {}),
      ...(data.endsAt !== undefined ? { endsAt: data.endsAt ? new Date(data.endsAt) : null } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    });
    await this.ads.save(ad);
    await this.audit.record('ad.update', 'ad', ad.id, {});
    await this.revalidate.tags(['ads', 'home']);
    return ad;
  }

  async deleteAd(id: string) {
    const ad = await this.ads.findOne({ where: { id, tenantId: this.tenantId } });
    if (!ad) throw new NotFoundException('Ad not found');
    await this.ads.remove(ad);
    await this.audit.record('ad.delete', 'ad', id, {});
    await this.revalidate.tags(['ads', 'home']);
    return { ok: true };
  }
}