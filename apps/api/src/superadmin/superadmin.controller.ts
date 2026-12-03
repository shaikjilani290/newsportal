import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { PlatformOnly } from '../common/decorators/platform.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { SuperadminService } from './superadmin.service';

@Controller('superadmin')
@PlatformOnly()
export class SuperadminController {
  constructor(private readonly service: SuperadminService) {}

  @Get('overview')
  @RequirePermissions('platform.analytics')
  overview() { return this.service.overview(); }

  @Get('analytics')
@RequirePermissions('platform.analytics')
analytics(@Query('days') days?: string) { return this.service.analytics(Number(days) || 30); }

@Get('tenants')
  @RequirePermissions('platform.tenants')
  tenants(@Query() query: Record<string, string | undefined>) {
    return this.service.listTenants({ page: Number(query.page) || 1, pageSize: Number(query.pageSize) || 20, q: query.q, status: query.status });
  }

  @Get('tenants/:id')
  @RequirePermissions('platform.tenants')
  tenant(@Param('id') id: string) { return this.service.getTenant(id); }

  @Post('tenants')
  @RequirePermissions('platform.tenants')
  createTenant(@Body() body: unknown) { return this.service.createTenant(body); }

  @Post('tenants/:id/status')
  @RequirePermissions('platform.tenants')
  status(@Param('id') id: string, @Body() body: { action?: 'activate' | 'suspend' | 'reactivate' | 'past_due'; reason?: string }) {
    return this.service.setStatus(id, body.action ?? 'activate', body.reason);
  }

  @Post('tenants/:id/plan')
  @RequirePermissions('platform.billing')
  plan(@Param('id') id: string, @Body() body: { planCode?: string; months?: number }) {
    return this.service.changePlan(id, body.planCode ?? 'free', body.months);
  }

  @Delete('tenants/:id')
  @RequirePermissions('platform.tenants')
  remove(@Param('id') id: string) { return this.service.softDelete(id); }

  @Post('tenants/:id/impersonate')
  @RequirePermissions('platform.impersonate')
  impersonate(@Param('id') id: string, @Body() body: { userId?: string }) {
    return this.service.impersonate(id, body.userId);
  }

  @Get('plans')
  @RequirePermissions('platform.plans')
  plans() { return this.service.listPlans(); }

  @Patch('plans/:code')
  @RequirePermissions('platform.plans')
  updatePlan(@Param('code') code: string, @Body() body: unknown) { return this.service.updatePlan(code, body); }

  @Get('jobs')
  @RequirePermissions('platform.jobs')
  jobs(@Query('status') status?: string) { return this.service.jobs(status); }

  @Post('jobs/:id/retry')
  @RequirePermissions('platform.jobs')
  retry(@Param('id') id: string) { return this.service.retryJob(id); }

  @Get('audit')
  @RequirePermissions('platform.audit')
  audit(@Query() query: Record<string, string | undefined>) {
    return this.service.auditLogsList({ page: Number(query.page) || 1, tenantId: query.tenantId, action: query.action });
  }

  @Get('health')
  @RequirePermissions('platform.settings')
  health() { return this.service.platformHealth(); }
}