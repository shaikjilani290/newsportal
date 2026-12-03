import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AuditLog, ImpersonationToken, Job, Plan, Tenant, TenantDomain, TenantSubscription, User,
} from '../database/entities';
import { SuperadminController } from './superadmin.controller';
import { SuperadminService } from './superadmin.service';
import { ProvisioningService } from './provisioning.service';
import { PublicSignupController } from './public-signup.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Tenant, User, Plan, TenantSubscription, TenantDomain, ImpersonationToken, Job, AuditLog]),
    JwtModule.register({}),
  ],
  controllers: [SuperadminController, PublicSignupController],
  providers: [SuperadminService, ProvisioningService],
  exports: [ProvisioningService],
})
export class SuperAdminModule {}