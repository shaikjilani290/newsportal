import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { Media, Tenant } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { AppConfigService } from '../config/app-config.service';
import { STORAGE_SERVICE, type StorageService } from '../common/storage/storage.interface';
import { AdminCommonService } from './admin-common.service';

const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

@Injectable()
export class MediaService {
  constructor(
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly context: TenantContextService,
    private readonly config: AppConfigService,
    private readonly common: AdminCommonService,
    @InjectRepository(Media) private readonly media: Repository<Media>,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
  ) {}

  view(media: Media) {
    const variants = media.variants ?? {};
    return {
      id: media.id, key: media.key, mime: media.mime, size: media.size, width: media.width, height: media.height,
      alt: media.alt, caption: media.caption, credit: media.credit, focalX: Number(media.focalX), focalY: Number(media.focalY),
      createdAt: media.createdAt,
      url: this.storage.publicUrl(media.key),
      variants: Object.fromEntries(Object.entries(variants).map(([name, key]) => [name, this.storage.publicUrl(key)])),
    };
  }

  async uploadImage(file: UploadedImage | undefined, meta: { alt?: string; caption?: string; credit?: string; folder?: string }): Promise<ReturnType<MediaService['view']>> {
    if (!file) throw new BadRequestException('No file uploaded');
    if (!IMAGE_MIME.has(file.mimetype)) throw new BadRequestException('Unsupported image format. Use JPEG, PNG, WebP, AVIF or GIF.');
    if (file.size > this.config.value.STORAGE_MAX_IMAGE_BYTES) throw new BadRequestException('Image is too large');
    let pipeline: sharp.Sharp;
    let metadata: sharp.Metadata;
    try {
      pipeline = sharp(file.buffer, { failOn: 'error', limitInputPixels: 80_000_000, animated: false }).rotate();
      metadata = await pipeline.metadata();
    } catch {
      throw new BadRequestException('The uploaded file is not a valid image');
    }
    if (!metadata.width || !metadata.height) throw new BadRequestException('Image dimensions could not be read');
    if (metadata.width * metadata.height > 80_000_000) throw new BadRequestException('Image dimensions are too large');
    const tenantId = this.context.getOrThrow().tenantId as string;
    const tenant = await this.tenants.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Publication not found');
    const limits = await this.common.planLimits();
    const id = randomUUID();
    const now = new Date();
    const prefix = 'tenants/' + tenantId + '/images/' + now.getUTCFullYear() + '/' + String(now.getUTCMonth() + 1).padStart(2, '0') + '/' + id;
    const targets = this.config.value.MEDIA_VARIANTS.split(',').map((v) => Number(v.trim())).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
    if (!targets.includes(1600)) targets.push(1600);
    const variants: Record<string, string> = {};
    let totalBytes = 0;
    let primaryKey = '';
    try {
      for (const width of targets) {
        const key = prefix + '-w' + width + '.webp';
        const output = await sharp(file.buffer).rotate().resize({ width, withoutEnlargement: true, fit: 'inside' }).webp({ quality: width >= 1024 ? 84 : 80, effort: 4 }).toBuffer({ resolveWithObject: true });
        await this.storage.put(key, output.data, { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' });
        variants['w' + width] = key;
        totalBytes += output.data.length;
        if (width >= 1024 || !primaryKey) primaryKey = key;
      }
      const projected = Number(tenant.storageUsedBytes ?? 0) + totalBytes;
      if (projected > limits.storageGb * 1024 * 1024 * 1024) {
        for (const key of Object.values(variants)) await this.storage.delete(key);
        throw new BadRequestException('Storage limit reached for your plan');
      }
      const originalKey = prefix + '-original.webp';
      const original = await sharp(file.buffer).rotate().webp({ quality: 90, effort: 3 }).toBuffer();
      await this.storage.put(originalKey, original, { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' });
      totalBytes += original.length;
      const saved = await this.media.save(this.media.create({
        tenantId, key: primaryKey, kind: 'image', mime: 'image/webp', size: totalBytes,
        width: metadata.width, height: metadata.height,
        alt: meta.alt?.slice(0, 300) ?? null, caption: meta.caption?.slice(0, 500) ?? null, credit: meta.credit?.slice(0, 200) ?? null,
        focalX: '0.50', focalY: '0.50', variants, originalKey, createdBy: this.context.currentUser().id,
      }));
      await this.common.updateStorageUsed(totalBytes);
      return this.view(saved);
    } catch (error) {
      for (const key of Object.values(variants)) { try { await this.storage.delete(key); } catch { /* best effort */ } }
      throw error;
    }
  }

  async list(page = 1, pageSize = 30, q?: string) {
    const tenantId = this.context.getOrThrow().tenantId as string;
    const builder = this.media.createQueryBuilder('m').where('m.tenant_id = :tenantId', { tenantId }).orderBy('m.created_at', 'DESC').skip((page - 1) * pageSize).take(Math.min(pageSize, 100));
    if (q) builder.andWhere('(m.alt LIKE :q OR m.caption LIKE :q OR m.original_key LIKE :q)', { q: '%' + q + '%' });
    const [rows, total] = await builder.getManyAndCount();
    return { items: rows.map((m) => this.view(m)), total, page, pageSize };
  }

  async update(id: string, meta: { alt?: string; caption?: string; credit?: string; focalX?: number; focalY?: number }) {
    const tenantId = this.context.getOrThrow().tenantId as string;
    const media = await this.media.findOne({ where: { id, tenantId } });
    if (!media) throw new NotFoundException('Media not found');
    if (meta.alt !== undefined) media.alt = meta.alt.slice(0, 300);
    if (meta.caption !== undefined) media.caption = meta.caption.slice(0, 500);
    if (meta.credit !== undefined) media.credit = meta.credit.slice(0, 200);
    if (meta.focalX !== undefined) media.focalX = String(Math.min(1, Math.max(0, meta.focalX)));
    if (meta.focalY !== undefined) media.focalY = String(Math.min(1, Math.max(0, meta.focalY)));
    return this.view(await this.media.save(media));
  }

  async remove(id: string): Promise<{ ok: boolean }> {
    const tenantId = this.context.getOrThrow().tenantId as string;
    const media = await this.media.findOne({ where: { id, tenantId } });
    if (!media) throw new NotFoundException('Media not found');
    const keys = new Set<string>([media.key, ...Object.values(media.variants ?? {})]);
    if (media.originalKey) keys.add(media.originalKey);
    for (const key of keys) { try { await this.storage.delete(key); } catch { /* best effort */ } }
    await this.media.remove(media);
    await this.tenants.decrement({ id: tenantId }, 'storageUsedBytes', media.size);
    return { ok: true };
  }
}
