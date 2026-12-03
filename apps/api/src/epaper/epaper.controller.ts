import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { JwtService } from '@nestjs/jwt';
import { EpaperService } from './epaper.service';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AppConfigService } from '../config/app-config.service';

interface UploadedPdf { buffer: Buffer; originalname: string; size: number; mimetype: string }

@Controller('admin/epaper')
export class AdminEpaperController {
  constructor(private readonly service: EpaperService) {}

  @Get()
  @RequirePermissions('epaper.read')
  list() { return this.service.adminList(); }

  @Post()
  @RequirePermissions('epaper.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 150 * 1024 * 1024 } }))
  create(@UploadedFile() file: UploadedPdf | undefined, @Body() body: Record<string, string>) { return this.service.create(file, body); }

  @Get(':id')
@RequirePermissions('epaper.read')
detail(@Param('id') id: string) { return this.service.adminDetail(id); }

@Post('pages/:pageId/clips')
@RequirePermissions('epaper.manage')
createClip(@Param('pageId') pageId: string, @Body() body: { x?: number; y?: number; width?: number; height?: number }) { return this.service.createClip(pageId, body); }

@Delete('clips/:id')
@RequirePermissions('epaper.manage')
removeClip(@Param('id') id: string) { return this.service.removeClip(id); }

@Post(':id/retry')
  @RequirePermissions('epaper.manage')
  retry(@Param('id') id: string) { return this.service.retry(id); }

  @Patch(':id/status')
  @RequirePermissions('epaper.manage')
  status(@Param('id') id: string, @Body() body: { status?: string }) { return this.service.setStatus(id, body.status ?? ''); }

  @Delete(':id')
  @RequirePermissions('epaper.manage')
  remove(@Param('id') id: string) { return this.service.remove(id); }
}

@Controller('public/epaper')
@Public()
export class PublicEpaperController {
  constructor(
    private readonly service: EpaperService,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  private async readerId(req: Request): Promise<string | null> {
    const token = req.cookies?.['tn_at'] as string | undefined;
    if (!token) return null;
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; scope: string }>(token, { secret: this.config.value.JWT_ACCESS_SECRET });
      return payload.scope === 'access' ? payload.sub : null;
    } catch { return null; }
  }

  @Get('editions')
  editions() { return this.service.publicEditions(); }

  @Get('editions/:id')
  async detail(@Param('id') id: string, @Req() req: Request) { return this.service.publicDetail(id, await this.readerId(req)); }

  @Get('clips/:token')
clip(@Param('token') token: string) { return this.service.publicClip(token); }

@Get('editions/:id/pdf')
  async pdf(@Param('id') id: string, @Req() req: Request) { return this.service.signedPdf(id, await this.readerId(req)); }
}