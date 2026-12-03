import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { EpaperClip, EpaperEdition, EpaperPage, ReaderSubscription } from '../database/entities';
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { STORAGE_SERVICE, type StorageService } from '../common/storage/storage.interface';
import { TenantContextService } from '../common/context/tenant-context';
import { JOB_QUEUE, type JobQueue } from '../common/queue/queue.interface';
import { slugify } from '@news/shared';

@Injectable()
export class EpaperService {
  constructor(
    @InjectRepository(EpaperEdition) private readonly editions: Repository<EpaperEdition>,
    @InjectRepository(EpaperPage) private readonly pages: Repository<EpaperPage>,
    @InjectRepository(ReaderSubscription) private readonly subscriptions: Repository<ReaderSubscription>,
@InjectRepository(EpaperClip) private readonly clips: Repository<EpaperClip>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    private readonly context: TenantContextService,
  ) {}

  async adminList() {
    return this.editions.find({ order: { publishDate: 'DESC', createdAt: 'DESC' }, take: 100 });
  }

  async create(file: { buffer: Buffer; originalname: string; size: number; mimetype: string } | undefined, body: { editionName?: string; publishDate?: string; isPremium?: string | boolean; status?: string }) {
    if (!file?.buffer?.length) throw new BadRequestException('PDF file is required');
    if (file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new BadRequestException('Uploaded file is not a valid PDF');
    const max = 150 * 1024 * 1024;
    if (file.size > max) throw new BadRequestException('PDF must be 150 MB or smaller');
    const tenant = this.context.getTenant();
    const editionName = (body.editionName ?? 'Main Edition').trim().slice(0, 100) || 'Main Edition';
    const publishDate = /^\d{4}-\d{2}-\d{2}$/.test(body.publishDate ?? '') ? body.publishDate : new Date().toISOString().slice(0, 10);
    if (await this.editions.findOne({ where: { tenantId: tenant.id, publishDate, editionSlug: slugify(editionName) } })) {
      throw new BadRequestException('An edition with this name and date already exists');
    }
    const edition = await this.editions.save(this.editions.create({
      tenantId: tenant.id, editionName, editionSlug: slugify(editionName), publishDate,
      isPremium: body.isPremium === true || body.isPremium === 'true', status: 'processing', pageCount: 0,
      pdfKey: null, pagesPrefix: null, error: null, createdBy: this.context.currentUser().id,
    }));
    const key = 'tenants/' + tenant.id + '/epaper/' + publishDate + '/' + edition.id + '/original.pdf';
    await this.storage.put(key, file.buffer, { contentType: 'application/pdf' });
    edition.pdfKey = key;
    await this.editions.save(edition);
    const job = await this.queue.enqueue('epaper.process', { editionId: edition.id, tenantId: tenant.id }, { tenantId: tenant.id, queue: 'epaper', maxAttempts: 3 });
    return { edition, jobId: job.id };
  }

  async retry(id: string) {
    const tenant = this.context.getTenant();
    const edition = await this.editions.findOne({ where: { id, tenantId: tenant.id } });
    if (!edition) throw new NotFoundException('Edition not found');
    if (!edition.pdfKey) throw new BadRequestException('Original PDF is missing');
    edition.status = 'processing'; edition.error = null;
    await this.editions.save(edition);
    const job = await this.queue.enqueue('epaper.process', { editionId: id, tenantId: tenant.id }, { tenantId: tenant.id, queue: 'epaper', maxAttempts: 3 });
    return { edition, jobId: job.id };
  }

  async setStatus(id: string, status: string) {
    const allowed = ['ready', 'published', 'archived'];
    if (!allowed.includes(status)) throw new BadRequestException('Invalid status');
    const tenant = this.context.getTenant();
    const edition = await this.editions.findOne({ where: { id, tenantId: tenant.id } });
    if (!edition) throw new NotFoundException('Edition not found');
    edition.status = status;
    await this.editions.save(edition);
    return edition;
  }

  async remove(id: string) {
    const tenant = this.context.getTenant();
    const edition = await this.editions.findOne({ where: { id, tenantId: tenant.id } });
    if (!edition) throw new NotFoundException('Edition not found');
    const pages = await this.pages.find({ where: { editionId: id, tenantId: tenant.id } });
    for (const page of pages) {
      for (const key of [page.thumbKey, page.medKey, page.highKey]) await this.storage.delete(key).catch(() => undefined);
      await this.pages.delete({ id: page.id, tenantId: tenant.id });
    }
    if (edition.pdfKey) await this.storage.delete(edition.pdfKey).catch(() => undefined);
    if (edition.pagesPrefix) {
      const leftovers = await this.storage.list(edition.pagesPrefix).catch(() => []);
      for (const item of leftovers) await this.storage.delete(item.key).catch(() => undefined);
    }
    await this.editions.delete({ id, tenantId: tenant.id });
    return { ok: true };
  }

  async adminDetail(id: string) {
  const tenant = this.context.getTenant();
  const edition = await this.editions.findOne({ where: { id, tenantId: tenant.id } });
  if (!edition) throw new NotFoundException('Edition not found');
  const [pages, clips] = await Promise.all([
    this.pages.find({ where: { editionId: id, tenantId: tenant.id }, order: { pageNumber: 'ASC' } }),
    this.clips.find({ where: { tenantId: tenant.id }, order: { createdAt: 'DESC' }, take: 100 }),
  ]);
  const pageIds = new Set(pages.map((page) => page.id));
  return {
    edition,
    pages: pages.map((page) => ({ id: page.id, pageNumber: page.pageNumber, width: page.width, height: page.height, medUrl: this.storage.publicUrl(page.medKey), thumbUrl: this.storage.publicUrl(page.thumbKey) })),
    clips: clips.filter((clip) => pageIds.has(clip.pageId)).map((clip) => ({ ...clip, url: this.storage.publicUrl(clip.key), shareUrl: '/clips/' + clip.shareToken })),
  };
}

async createClip(pageId: string, body: { x?: number; y?: number; width?: number; height?: number }) {
  const tenant = this.context.getTenant();
  const page = await this.pages.findOne({ where: { id: pageId, tenantId: tenant.id } });
  if (!page) throw new NotFoundException('E-paper page not found');
  const pageWidth = page.width || 1800;
  const pageHeight = page.height || 2400;
  const x = Math.round(Number(body.x));
  const y = Math.round(Number(body.y));
  const width = Math.round(Number(body.width));
  const height = Math.round(Number(body.height));
  if (![x, y, width, height].every(Number.isFinite) || width < 40 || height < 40) throw new BadRequestException('Clip rectangle is too small');
  if (x < 0 || y < 0 || x + width > pageWidth || y + height > pageHeight) throw new BadRequestException('Clip rectangle is outside the page');
  const source = await this.storage.get(page.highKey);
  const clip = await sharp(source)
    .extract({ left: x, top: y, width, height })
    .resize({ width: Math.min(1400, width * 2), withoutEnlargement: false })
    .webp({ quality: 86 })
    .toBuffer();
  const key = 'tenants/' + tenant.id + '/clips/' + randomBytes(12).toString('hex') + '.webp';
  await this.storage.put(key, clip, { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' });
  const record = await this.clips.save(this.clips.create({
    tenantId: tenant.id, pageId, key, x, y, width, height,
    shareToken: randomBytes(18).toString('base64url'), createdBy: this.context.currentUser().id,
  }));
  return { clip: { ...record, url: this.storage.publicUrl(key), shareUrl: '/clips/' + record.shareToken } };
}

async removeClip(id: string) {
  const tenant = this.context.getTenant();
  const clip = await this.clips.findOne({ where: { id, tenantId: tenant.id } });
  if (!clip) throw new NotFoundException('Clip not found');
  await this.storage.delete(clip.key).catch(() => undefined);
  await this.clips.delete({ id, tenantId: tenant.id });
  return { ok: true };
}

async publicClip(token: string) {
  const tenant = this.context.getTenant();
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) throw new NotFoundException('Clip not found');
  const clip = await this.clips.findOne({ where: { shareToken: token, tenantId: tenant.id } });
  if (!clip) throw new NotFoundException('Clip not found');
  const page = await this.pages.findOne({ where: { id: clip.pageId, tenantId: tenant.id } });
  const edition = page
    ? await this.editions.findOne({ where: { id: page.editionId, tenantId: tenant.id, status: In(['ready', 'published']) } })
    : null;
  if (!page || !edition) throw new NotFoundException('Clip not found');
  return {
    shareToken: clip.shareToken, url: this.storage.publicUrl(clip.key), width: clip.width, height: clip.height,
    edition: { id: edition.id, name: edition.editionName, publishDate: edition.publishDate, pageNumber: page.pageNumber },
  };
}

async publicEditions() {
    const tenant = this.context.getTenant();
    return this.editions.find({
      where: { tenantId: tenant.id, status: 'published' },
      order: { publishDate: 'DESC' },
      take: 60,
      select: ['id', 'editionName', 'editionSlug', 'publishDate', 'isPremium', 'pageCount', 'status', 'createdAt'],
    });
  }

  async publicDetail(id: string, readerId: string | null) {
    const tenant = this.context.getTenant();
    const edition = await this.editions.findOne({ where: { id, tenantId: tenant.id, status: 'published' } });
    if (!edition) throw new NotFoundException('E-paper edition not found');
    const subscribed = edition.isPremium ? await this.hasActiveSubscription(tenant.id, readerId) : true;
    const pages = await this.pages.find({ where: { editionId: id, tenantId: tenant.id }, order: { pageNumber: 'ASC' } });
    const result = await Promise.all(pages.map(async (page) => ({
      id: page.id, pageNumber: page.pageNumber, width: page.width, height: page.height, hotspots: subscribed ? page.hotspots : [],
      thumbUrl: this.storage.publicUrl(page.thumbKey),
      medUrl: subscribed ? this.storage.publicUrl(page.medKey) : null,
      highUrl: subscribed ? await this.storage.signedUrl(page.highKey, { tenantId: tenant.id, expiresInSeconds: 3600, subscriptionId: null }) : null,
      locked: !subscribed,
    })));
    return {
      edition: { id: edition.id, editionName: edition.editionName, editionSlug: edition.editionSlug, publishDate: edition.publishDate, isPremium: edition.isPremium, pageCount: edition.pageCount, status: edition.status },
      pages: result, locked: !subscribed, freePreviewPages: subscribed ? pages.length : Math.min(1, pages.length),
    };
  }

  async signedPdf(id: string, readerId: string | null) {
    const tenant = this.context.getTenant();
    const edition = await this.editions.findOne({ where: { id, tenantId: tenant.id, status: 'published' } });
    if (!edition || !edition.pdfKey) throw new NotFoundException('PDF not available');
    if (edition.isPremium && !(await this.hasActiveSubscription(tenant.id, readerId))) throw new BadRequestException('An active reader subscription is required');
    return { url: await this.storage.signedUrl(edition.pdfKey, { tenantId: tenant.id, expiresInSeconds: 900, downloadName: edition.editionName + '-' + edition.publishDate + '.pdf' }) };
  }

  async hasActiveSubscription(tenantId: string, readerId: string | null): Promise<boolean> {
    if (!readerId) return false;
    const count = await this.subscriptions.createQueryBuilder('s')
      .where('s.tenantId = :tenantId', { tenantId })
      .andWhere('s.userId = :readerId', { readerId })
      .andWhere('s.status = :status', { status: 'active' })
      .andWhere('s.currentPeriodEnd > :now', { now: new Date() })
      .getCount();
    return count > 0;
  }
}