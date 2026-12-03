import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PushCampaign, PushDelivery, PushSubscription, Tenant } from '../database/entities';
import { AuthModule } from '../auth/auth.module';
import { PushService } from './push.service';
import { AdminPushController, PublicPushController } from './push.controller';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([PushSubscription, PushCampaign, PushDelivery, Tenant])],
  controllers: [PublicPushController, AdminPushController],
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}