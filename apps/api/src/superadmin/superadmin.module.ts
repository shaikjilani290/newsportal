import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AuditLog, Coupon, DomainProvisioningLog, ImpersonationToken, Job, Plan, PlatformInvoice,
  PlatformNotification, PlatformPayment, PlatformSetting, Tenant, TenantDomain, TenantSubscription, User,
} from '../database/entities';
import { SuperadminController } from './superadmin.controller';
import { SuperadminService } from './superadmin.service';
import { ProvisioningService } from './provisioning.service';
import { SubscriptionService } from './subscription.service';
import { OnboardingService } from './onboarding.service';
import { PlatformLifecycleService } from './lifecycle.service';
import { PublicSignupController } from './public-signup.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Tenant, User, Plan, TenantSubscription, TenantDomain, ImpersonationToken, Job, AuditLog,
      PlatformSetting, PlatformInvoice, PlatformPayment, Coupon, DomainProvisioningLog, PlatformNotification,
    ]),
    JwtModule.register({}),
  ],
  controllers: [SuperadminController, PublicSignupController],
  providers: [SuperadminService, ProvisioningService, SubscriptionService, OnboardingService, PlatformLifecycleService],
  exports: [ProvisioningService, SubscriptionService],
})
export class SuperAdminModule {}
