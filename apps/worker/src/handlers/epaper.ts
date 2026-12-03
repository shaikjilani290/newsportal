import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import sharp from 'sharp';
import { pool } from '../db';
import { storage } from '../storage/storage';
import { workerConfig } from '../config';

interface MupdfPixmap { asPNG(): Uint8Array; }
interface MupdfPage { toPixmap(matrix: unknown, colorspace: unknown, alpha: boolean, annotations: boolean): MupdfPixmap; }
interface MupdfDocument { countPages(): number; loadPage(index: number): MupdfPage; }
interface MupdfModule {
  Document: { openDocument(data: Uint8Array, magic: string): MupdfDocument };
  Matrix: { scale(x: number, y: number): unknown };
  ColorSpace: { DeviceRGB: unknown };
}

async function loadMupdf(): Promise<MupdfModule> {
  const importer = new Function('specifier', 'return import(specifier);') as (specifier: string) => Promise<unknown>;
  return importer('mupdf') as Promise<MupdfModule>;
}

export async function processEpaper(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const editionId = String(payload.editionId ?? '');
  const tenantId = String(payload.tenantId ?? '');
  if (!editionId || !tenantId) throw new Error('editionId and tenantId are required');
  const [rows] = await pool.query<import('mysql2').RowDataPacket[]>('SELECT id, tenant_id AS tenantId, pdf_key AS pdfKey, pages_prefix AS pagesPrefix, status FROM epaper_editions WHERE id = ? AND tenant_id = ?', [editionId, tenantId]);
  if (!rows.length) throw new Error('E-paper edition not found');
  const edition = rows[0] as { id: string; tenantId: string; pdfKey: string | null; pagesPrefix: string | null; status: string };
  if (!edition.pdfKey) throw new Error('Original PDF is missing');
  await pool.execute("UPDATE epaper_editions SET status = 'processing', error = NULL, updated_at = UTC_TIMESTAMP(6) WHERE id = ? AND tenant_id = ?", [editionId, tenantId]);
  try {
    const buffer = await storage.get(edition.pdfKey);
    const mupdf = await loadMupdf();
    const document = mupdf.Document.openDocument(new Uint8Array(buffer), 'application/pdf');
    const pageCount = document.countPages();
    if (pageCount < 1 || pageCount > 200) throw new Error('PDF must contain between 1 and 200 pages');
    const prefix = edition.pagesPrefix ?? 'tenants/' + tenantId + '/epaper/pages/' + editionId;
    const old = await pool.query<import('mysql2').RowDataPacket[]>('SELECT id, thumb_key, med_key, high_key FROM epaper_pages WHERE edition_id = ? AND tenant_id = ?', [editionId, tenantId]);
    for (const page of old[0] as Array<{ id: string; thumb_key: string; med_key: string; high_key: string }>) {
      for (const key of [page.thumb_key, page.med_key, page.high_key]) await storage.delete(key).catch(() => undefined);
    }
    await pool.execute('DELETE FROM epaper_pages WHERE edition_id = ? AND tenant_id = ?', [editionId, tenantId]);
    const created: Array<{ pageNumber: number; width: number; height: number }> = [];
    const tempDir = path.join(workerConfig.paths.tmp, editionId);
    await fs.mkdir(tempDir, { recursive: true });
    for (let index = 0; index < pageCount; index += 1) {
      const page = document.loadPage(index);
      const pixmap = page.toPixmap(mupdf.Matrix.scale(2, 2), mupdf.ColorSpace.DeviceRGB, false, true);
      const png = Buffer.from(pixmap.asPNG());
      const meta = await sharp(png).metadata();
      if (!meta.width || !meta.height) throw new Error('Page ' + (index + 1) + ' could not be rendered');
      const pageNumber = index + 1;
      const base = prefix + '/p' + String(pageNumber).padStart(3, '0');
      const targets = [
        { name: 'thumb', width: 400, quality: 74 },
        { name: 'med', width: 1000, quality: 82 },
        { name: 'high', width: 1800, quality: 88 },
      ];
      const keys: Record<string, string> = {};
      for (const target of targets) {
        const output = await sharp(png).resize({ width: target.width, withoutEnlargement: true, fit: 'inside' }).webp({ quality: target.quality, effort: 4 }).toBuffer();
        const key = base + '-' + target.name + '.webp';
        await storage.put(key, output, { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' });
        keys[target.name] = key;
      }
      await pool.execute(
        'INSERT INTO epaper_pages (id, tenant_id, edition_id, page_number, thumb_key, med_key, high_key, width, height, hotspots, created_at, updated_at) VALUES (UUID(), ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))',
        [tenantId, editionId, pageNumber, keys.thumb, keys.med, keys.high, meta.width, meta.height, JSON.stringify([])],
      );
      created.push({ pageNumber, width: meta.width, height: meta.height });
      await fs.rm(path.join(tempDir, 'p' + pageNumber + '.png'), { force: true }).catch(() => undefined);
    }
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    await pool.execute("UPDATE epaper_editions SET status = 'ready', page_count = ?, pages_prefix = ?, ready_at = UTC_TIMESTAMP(6), error = NULL, updated_at = UTC_TIMESTAMP(6) WHERE id = ? AND tenant_id = ?", [created.length, prefix, editionId, tenantId]);
    await revalidate(['epaper', 'epaper:' + editionId]);
    return { pages: created.length, prefix };
  } catch (error) {
    await pool.execute('UPDATE epaper_editions SET status = ?, error = ?, updated_at = UTC_TIMESTAMP(6) WHERE id = ? AND tenant_id = ?', ['failed', (error instanceof Error ? error.message : String(error)).slice(0, 1000), editionId, tenantId]);
    throw error;
  }
}

export async function revalidate(tags: string[]): Promise<void> {
  if (!workerConfig.revalidateUrl) return;
  try {
    await fetch(workerConfig.revalidateUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-revalidate-secret': workerConfig.revalidateSecret },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(8000),
    });
  } catch { /* revalidation is best effort */ }
}