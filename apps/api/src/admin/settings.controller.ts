import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { Public } from '../common/decorators/public.decorator';
import { TenantOptional } from '../common/decorators/platform.decorator';
import { SettingsService } from './settings.service';

@Controller('admin/settings')
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get()
  @RequirePermissions('settings.manage')
  overview() { return this.service.overview(); }

  @Patch()
  @RequirePermissions('settings.manage')
  update(@Body() body: unknown) { return this.service.updateSettings(body); }

  @Patch('branding')
  @RequirePermissions('settings.manage')
  branding(@Body() body: unknown) { return this.service.updateBranding(body); }

  @Get('domains')
  @RequirePermissions('domain.manage')
  domains() { return this.service.listDomains(); }

  @Post('domains')
  @RequirePermissions('domain.manage')
  add(@Body() body: { domain?: string; alias?: boolean }) { return this.service.addDomain(body.domain ?? '', Boolean(body.alias)); }

  @Post('domains/:id/verify')
  @RequirePermissions('domain.manage')
  verify(@Param('id') id: string) { return this.service.verifyDomain(id); }

  @Post('domains/:id/primary')
  @RequirePermissions('domain.manage')
  primary(@Param('id') id: string) { return this.service.makePrimary(id); }

  @Delete('domains/:id')
  @RequirePermissions('domain.manage')
  remove(@Param('id') id: string) { return this.service.removeDomain(id); }

  @Patch('reader-subscription')
  @RequirePermissions('settings.manage')
  readerPrice(@Body() body: { priceInr?: number }) { return this.service.updateSubscriptionPrice(Number(body.priceInr ?? 0)); }
}

@Controller('public/domain')
export class DomainAskController {
  constructor(private readonly service: SettingsService) {}

  @Get('ask')
  @Public()
  @TenantOptional()
  async ask(@Query('domain') domain = '') {
    const result = await this.service.domainAsk(domain);
    // Caddy On-Demand TLS treats any non-2xx response as a refusal. Unknown,
    // unverified, suspended and expired domains must not receive a certificate.
    if (!result.ok) throw new ForbiddenException(result.reason ?? 'Domain is not authorized');
    return result;
  }
}
