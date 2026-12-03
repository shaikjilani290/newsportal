import { BadRequestException, Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AnalyticsService } from './analytics.service';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CryptoService } from '../common/services/crypto.service';

@Controller()
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService, private readonly crypto: CryptoService) {}

  @Get('admin/analytics/overview')
  @RequirePermissions('analytics.view')
  overview(@Query('days') days?: string) {
    return this.analytics.overview(Number(days) || 30);
  }

  @Get('admin/analytics/realtime')
  @RequirePermissions('analytics.view')
  realtime(@Query('minutes') minutes?: string) {
    return this.analytics.realtime(Number(minutes) || 30);
  }

  @Public()
  @Post('public/views')
  async track(@Body() body: { articleId?: string; session?: string }, @Req() req: Request) {
    const articleId = (body.articleId ?? '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(articleId)) throw new BadRequestException('A valid article id is required');
    const supplied = (body.session ?? req.cookies?.['tn_vid'] ?? '').toString().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const fingerprint = supplied || [req.ip, req.headers['user-agent'], new Date().toISOString().slice(0, 10)].join('|');
    const session = this.crypto.sha256(fingerprint);
    const ipHash = this.crypto.sha256((req.ip ?? '') + ':' + new Date().toISOString().slice(0, 10));
    return this.analytics.record(articleId, session, ipHash);
  }
}
