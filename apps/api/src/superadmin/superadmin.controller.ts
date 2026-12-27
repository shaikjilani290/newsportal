import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PlatformOnly } from '../common/decorators/platform.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { SuperadminService } from './superadmin.service';
import { OnboardingService } from './onboarding.service';

@Controller('superadmin')
@PlatformOnly()
export class SuperadminController {
  constructor(
    private readonly service: SuperadminService,
    private readonly onboarding: OnboardingService,
  ) {}

  @Get('overview')
  @RequirePermissions('platform.analytics')
  overview() { return this.service.overview(); }

  @Get('analytics')
  @RequirePermissions('platform.analytics')
  analytics(@Query('days') days?: string) { return this.service.analytics(Number(days) || 30); }

  // -------------------------------------------------------------------------
  // Tenants
  // -------------------------------------------------------------------------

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
  plan(@Param('id') id: string, @Body() body: unknown) {
    return this.service.changePlan(id, body);
  }

  @Post('tenants/:id/subscription/renew')
  @RequirePermissions('platform.billing')
  renewTenant(@Param('id') id: string, @Body() body: { markPaid?: boolean }) {
    return this.service.renewSubscription(id, { markPaid: body?.markPaid });
  }

  @Post('tenants/:id/subscription/cancel')
  @RequirePermissions('platform.billing')
  cancelTenant(@Param('id') id: string) {
    return this.service.cancelSubscription(id);
  }

  @Post('tenants/:id/storage')
  @RequirePermissions('platform.storage')
  storage(@Param('id') id: string, @Body() body: { extraStorageGb?: number }) {
    return this.service.addStorage(id, Number(body?.extraStorageGb ?? 0));
  }

  @Delete('tenants/:id')
  @RequirePermissions('platform.tenants')
  remove(@Param('id') id: string) { return this.service.softDelete(id); }

  @Post('tenants/:id/impersonate')
  @RequirePermissions('platform.impersonate')
  impersonate(@Param('id') id: string, @Body() body: { userId?: string }) {
    return this.service.impersonate(id, body.userId);
  }

  // -------------------------------------------------------------------------
  // Onboarding wizard
  // -------------------------------------------------------------------------

  @Post('onboarding')
  @RequirePermissions('platform.tenants')
  onboardingStart(@Body() body: unknown) { return this.onboarding.start(body, this.service['actorId']); }

  @Get('onboarding/:id')
  @RequirePermissions('platform.tenants')
  onboardingStatus(@Param('id') id: string) { return this.onboarding.status(id); }

  @Patch('onboarding/:id/plan')
  @RequirePermissions('platform.billing')
  onboardingPlan(@Param('id') id: string, @Body() body: unknown) { return this.onboarding.setPlan(id, body, this.service['actorId']); }

  @Post('onboarding/:id/domain')
  @RequirePermissions('platform.domains')
  onboardingDomain(@Param('id') id: string, @Body() body: unknown) { return this.onboarding.setDomain(id, body, this.service['actorId']); }

  @Patch('onboarding/:id/branding')
  @RequirePermissions('platform.tenants')
  onboardingBranding(@Param('id') id: string, @Body() body: unknown) { return this.onboarding.setBranding(id, body, this.service['actorId']); }

  @Post('onboarding/:id/logo')
  @RequirePermissions('platform.tenants')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 16 * 1024 * 1024, files: 1 } }))
  onboardingLogo(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.onboarding.uploadLogo(id, file, this.service['actorId']);
  }

  @Patch('onboarding/:id/language')
  @RequirePermissions('platform.tenants')
  onboardingLanguage(@Param('id') id: string, @Body() body: unknown) { return this.onboarding.setLanguage(id, body, this.service['actorId']); }

  @Post('onboarding/:id/domains/:domainId/verify')
  @RequirePermissions('platform.domains')
  onboardingVerify(@Param('id') id: string, @Param('domainId') domainId: string) { return this.onboarding.verifyDomain(id, domainId, this.service['actorId']); }

  @Post('onboarding/:id/domains/:domainId/provision')
  @RequirePermissions('platform.domains')
  onboardingProvision(@Param('id') id: string, @Param('domainId') domainId: string) { return this.onboarding.provision(id, domainId, this.service['actorId']); }

  @Post('onboarding/:id/activate')
  @RequirePermissions('platform.tenants')
  onboardingActivate(@Param('id') id: string) { return this.onboarding.activate(id, this.service['actorId']); }

  // -------------------------------------------------------------------------
  // Domains + SSL
  // -------------------------------------------------------------------------

  @Get('domains')
  @RequirePermissions('platform.domains')
  domains(@Query() query: Record<string, string | undefined>) {
    return this.service.listDomains({ q: query.q, status: query.status, tenantId: query.tenantId, sslStatus: query.sslStatus });
  }

  @Post('domains')
  @RequirePermissions('platform.domains')
  createDomain(@Body() body: { tenantId?: string; domain?: string; alias?: boolean }) { return this.service.createDomain(body); }

  @Get('domains/:id')
  @RequirePermissions('platform.domains')
  domain(@Param('id') id: string) { return this.service.getDomain(id); }

  @Post('domains/:id/verify')
  @RequirePermissions('platform.domains')
  verifyDomain(@Param('id') id: string) { return this.service.verifyDomain(id); }

  @Post('domains/:id/provision')
  @RequirePermissions('platform.domains')
  provisionDomain(@Param('id') id: string) { return this.service.provisionDomain(id); }

  @Post('domains/:id/retry')
  @RequirePermissions('platform.domains')
  retryProvision(@Param('id') id: string) { return this.service.retryProvisioning(id); }

  @Post('domains/:id/refresh-ssl')
  @RequirePermissions('platform.domains')
  refreshSsl(@Param('id') id: string) { return this.service.refreshSsl(id); }

  @Post('domains/:id/renew-ssl')
  @RequirePermissions('platform.domains')
  renewSsl(@Param('id') id: string) { return this.service.renewSsl(id); }

  @Post('domains/:id/renew')
  @RequirePermissions('platform.billing')
  renewDomain(@Param('id') id: string, @Body() body: { years?: number }) { return this.service.renewDomain(id, Number(body?.years) || 1); }

  @Post('domains/:id/suspend')
  @RequirePermissions('platform.domains')
  suspendDomain(@Param('id') id: string, @Body() body: { reason?: string }) { return this.service.suspendDomain(id, body?.reason); }

  @Post('domains/:id/reactivate')
  @RequirePermissions('platform.domains')
  reactivateDomain(@Param('id') id: string) { return this.service.reactivateDomain(id); }

  @Post('domains/:id/primary')
  @RequirePermissions('platform.domains')
  primaryDomain(@Param('id') id: string) { return this.service.setPrimaryDomain(id); }

  @Delete('domains/:id')
  @RequirePermissions('platform.domains')
  removeDomain(@Param('id') id: string) { return this.service.removeDomain(id); }

  @Get('provisioning-logs')
  @RequirePermissions('platform.domains')
  provisioningLogs(@Query() query: Record<string, string | undefined>) {
    return this.service.provisioningLogs({ tenantId: query.tenantId, domainId: query.domainId, status: query.status, limit: Number(query.limit) || 100 });
  }

  @Get('ssl')
  @RequirePermissions('platform.domains')
  ssl(@Query('status') status?: string) { return this.service.listSsl({ status }); }

  // -------------------------------------------------------------------------
  // Hosting, storage, billing, revenue
  // -------------------------------------------------------------------------

  @Get('hosting')
  @RequirePermissions('platform.storage')
  hosting() { return this.service.hosting(); }

  @Get('plans')
  @RequirePermissions('platform.plans')
  plans() { return this.service.listPlans(); }

  @Patch('plans/:code')
  @RequirePermissions('platform.plans')
  updatePlan(@Param('code') code: string, @Body() body: unknown) { return this.service.updatePlan(code, body); }

  @Get('coupons')
  @RequirePermissions('platform.billing')
  coupons() { return this.service.listCoupons(); }

  @Post('coupons')
  @RequirePermissions('platform.billing')
  createCoupon(@Body() body: unknown) { return this.service.createCoupon(body); }

  @Patch('coupons/:id')
  @RequirePermissions('platform.billing')
  updateCoupon(@Param('id') id: string, @Body() body: unknown) { return this.service.updateCoupon(id, body); }

  @Delete('coupons/:id')
  @RequirePermissions('platform.billing')
  removeCoupon(@Param('id') id: string) { return this.service.removeCoupon(id); }

  @Get('subscriptions')
  @RequirePermissions('platform.billing')
  subscriptions(@Query() query: Record<string, string | undefined>) {
    return this.service.listSubscriptions({ status: query.status, tenantId: query.tenantId });
  }

  @Post('subscriptions/:id/renew')
  @RequirePermissions('platform.billing')
  renewSubscription(@Param('id') id: string, @Body() body: { markPaid?: boolean }) { return this.service.renewSubscription(id, { markPaid: body?.markPaid }); }

  @Post('subscriptions/:id/cancel')
  @RequirePermissions('platform.billing')
  cancelSubscription(@Param('id') id: string) { return this.service.cancelSubscription(id); }

  @Get('invoices')
  @RequirePermissions('platform.billing')
  invoices(@Query() query: Record<string, string | undefined>) {
    return this.service.listInvoices({ tenantId: query.tenantId, status: query.status });
  }

  @Post('invoices/:id/pay')
  @RequirePermissions('platform.billing')
  payInvoice(@Param('id') id: string) { return this.service.markInvoicePaid(id); }

  @Get('payments')
  @RequirePermissions('platform.billing')
  payments(@Query() query: Record<string, string | undefined>) {
    return this.service.listPayments({ tenantId: query.tenantId });
  }

  @Get('revenue')
  @RequirePermissions('platform.billing')
  revenue() { return this.service.revenueReport(); }

  // -------------------------------------------------------------------------
  // Users, settings, notifications, jobs, audit, health
  // -------------------------------------------------------------------------

  @Get('users')
  @RequirePermissions('platform.tenants')
  users(@Query() query: Record<string, string | undefined>) {
    return this.service.listUsers({
      q: query.q, role: query.role, tenantId: query.tenantId,
      page: Number(query.page) || 1, pageSize: Number(query.pageSize) || 25,
    });
  }

  @Patch('users/:id')
  @RequirePermissions('platform.tenants')
  updateUser(@Param('id') id: string, @Body() body: { isActive?: boolean }) { return this.service.updateUser(id, body); }

  @Get('settings')
  @RequirePermissions('platform.settings')
  settings() { return this.service.getSettings(); }

  @Patch('settings')
  @RequirePermissions('platform.settings')
  updateSettings(@Body() body: unknown) { return this.service.updateSettings(body); }

  @Get('notifications')
  @RequirePermissions('platform.analytics')
  notifications(@Query('unread') unread?: string) { return this.service.listNotifications({ unread: unread === '1' || unread === 'true' }); }

  @Post('notifications/read')
  @RequirePermissions('platform.analytics')
  readNotifications(@Body() body: { id?: string }) { return this.service.markNotificationsRead(body?.id); }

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
