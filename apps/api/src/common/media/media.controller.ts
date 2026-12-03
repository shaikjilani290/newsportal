import { Controller, Get, Inject, Param, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Public } from '../decorators/public.decorator';
import { TenantOptional } from '../decorators/platform.decorator';
import { AppConfigService } from '../../config/app-config.service';
import { CryptoService } from '../services/crypto.service';
import { STORAGE_SERVICE, sanitizeKey, type StorageService } from '../storage/storage.interface';

const MIME: Record<string, string> = {
  webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', avif: 'image/avif',
  svg: 'image/svg+xml', pdf: 'application/pdf', mp3: 'audio/mpeg', m4a: 'audio/mp4',
};

function isProtected(key: string): boolean {
  return /\/epaper\/.*-(high)\.webp$/.test(key) || /\/epaper\/.*\/original\.pdf$/.test(key) || key.includes('/premium/');
}

@Controller('media')
@Public()
@TenantOptional()
export class MediaController {
  constructor(
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly crypto: CryptoService,
    private readonly config: AppConfigService,
  ) {}

  @Get('signed')
  async signed(@Query('token') token: string, @Res() res: Response): Promise<void> {
    const payload = this.crypto.verifyPayload<{ key: string; tenantId: string; exp: number; name?: string }>(token, this.config.value.GATEWAY_SECRET);
    if (!payload || payload.exp < Math.floor(Date.now() / 1000)) {
      res.status(403).json({ message: 'Signed URL expired or invalid' });
      return;
    }
    await this.send(payload.key, res, payload.name ?? undefined);
  }

  @Get('*')
  async publicFile(@Param() params: Record<string, string>, @Req() req: Request, @Res() res: Response): Promise<void> {
    const raw = (req.params as Record<string, unknown>)['0'];
    const key = Array.isArray(raw) ? raw.join('/') : String(raw ?? '');
    if (!key || isProtected(key) || this.config.value.STORAGE_DRIVER !== 'local') {
      res.status(404).end();
      return;
    }
    await this.send(key, res);
  }

  private async send(key: string, res: Response, downloadName?: string): Promise<void> {
    let safe: string;
    try { safe = sanitizeKey(key); } catch { res.status(400).json({ message: 'Invalid key' }); return; }
    try {
      const head = await this.storage.head(safe);
      if (!head) { res.status(404).end(); return; }
      const body = await this.storage.get(safe);
      const ext = safe.split('.').pop()?.toLowerCase() ?? '';
      res.setHeader('Content-Type', MIME[ext] ?? 'application/octet-stream');
      res.setHeader('Content-Length', String(body.length));
      res.setHeader('Cache-Control', isProtected(safe) ? 'private, no-store' : 'public, max-age=31536000, immutable');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (downloadName) res.setHeader('Content-Disposition', 'attachment; filename="' + downloadName.replace(/[^\w. -]/g, '_') + '"');
      res.send(body);
    } catch {
      res.status(404).end();
    }
  }
}
