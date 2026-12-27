import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AuditLog, Coupon, DomainProvisioningLog, DomainRenewal, Plan, PlatformInvoice, PlatformNotification,
  PlatformPayment, Tenant, TenantDomain, TenantSubscription,
} from '../database/entities';
import { AppConfigService } from '../config/app-config.service';
import { AuditService } from './services/audit.service';
import { MemoryCacheService, RedisCacheService } from './services/cache.service';
import { CryptoService } from './services/crypto.service';
import { LogMailService, SmtpMailService } from './services/mail.service';
import { DomainProvisioningService } from './services/domain-provisioning.service';
import { PlatformNotificationsService } from './services/platform-notifications.service';
import { TenantContextService } from './context/tenant-context';
import { TenantResolverService } from './tenant/tenant-resolver.service';
import { TenantMiddleware } from './tenant/tenant.middleware';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([
    Tenant, TenantDomain, AuditLog, Plan, TenantSubscription, DomainProvisioningLog, DomainRenewal,
    PlatformInvoice, PlatformPayment, PlatformNotification, Coupon,
  ])],
  providers: [
    AppConfigService,
    TenantContextService,
    TenantResolverService,
    TenantMiddleware,
    CryptoService,
    AuditService,
    PlatformNotificationsService,
    DomainProvisioningService,
    MemoryCacheService,
    LogMailService,
    SmtpMailService,
    {
      provide: 'CACHE_SERVICE',
      inject: [AppConfigService, MemoryCacheService, TenantContextService],
      useFactory: (config: AppConfigService, memory: MemoryCacheService, context: TenantContextService) =>
        config.value.CACHE_DRIVER === 'redis' ? new RedisCacheService(config, context) : memory,
    },
    {
      provide: 'MAIL_SERVICE',
      inject: [AppConfigService, LogMailService, SmtpMailService],
      useFactory: (config: AppConfigService, log: LogMailService, smtp: SmtpMailService) =>
        config.value.MAIL_DRIVER === 'smtp' ? smtp : log,
    },
  ],
  exports: [
    AppConfigService, TenantContextService, TenantResolverService, TenantMiddleware,
    CryptoService, AuditService, DomainProvisioningService, PlatformNotificationsService,
    'CACHE_SERVICE', 'MAIL_SERVICE',
  ],
})
export class CommonModule {}
