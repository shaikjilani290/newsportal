import { Body, Controller, Get, Headers, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { RateLimitGuard } from '../common/guards/rate-limit.guard';
import { AppConfigService } from '../config/app-config.service';
import { PushService } from './push.service';

@Controller('public/push')
@Public()
export class PublicPushController {
  constructor(private readonly service: PushService, private readonly jwt: JwtService, private readonly config: AppConfigService) {}

  @Get('vapid-key') key() { return this.service.publicKey(); }

  @Post('subscribe')
  @UseGuards(RateLimitGuard)
  async subscribe(@Body() body: { subscription?: { endpoint: string; keys: { p256dh: string; auth: string } }; topics?: string[] }, @Headers('cookie') cookie?: string) {
    // The account id is derived only from the verified access cookie; any
    // client-supplied userId is ignored so one browser cannot bind another
    // account's subscriptions.
    let userId: string | null = null;
    const token = /(?:^|;\s*)tn_at=([^;]+)/.exec(cookie ?? '')?.[1];
    if (token) {
      try {
        const payload = await this.jwt.verifyAsync<{ sub: string; tenantId?: string | null; scope?: string }>(decodeURIComponent(token), { secret: this.config.value.JWT_ACCESS_SECRET });
        if (payload.scope === 'access') userId = payload.sub;
      } catch { userId = null; }
    }
    return this.service.subscribe({ subscription: body.subscription as never, topics: body.topics, userId });
  }

  @Post('unsubscribe')
  @HttpCode(200)
  unsubscribe(@Body() body: { endpoint?: string }) { return this.service.unsubscribe(body.endpoint ?? ''); }
}

@Controller('admin/push')
@RequirePermissions('push.manage')
export class AdminPushController {
  constructor(private readonly service: PushService) {}
  @Get() overview() { return this.service.overview(); }
  @Get('campaigns') campaigns() { return this.service.listCampaigns(); }
  @Post('campaigns') create(@Body() body: { title: string; body: string; url?: string; topics?: string[] }) { return this.service.createCampaign(body); }
  @Post('campaigns/:id/send') send(@Param('id') id: string) { return this.service.send(id); }
  @Post('test') test(@Body() body: { title: string; body: string; url?: string }) { return this.service.sendTest(body.title, body.body, body.url); }
  @Get('vapid') key() { return this.service.publicKey(); }
}