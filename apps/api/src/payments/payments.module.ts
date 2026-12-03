import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Invoice, Payment, ReaderSubscription, Tenant, User } from '../database/entities';
import { PaymentWebhookController, ReaderPaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { RazorpayClient } from './razorpay.client';

@Module({
  imports: [TypeOrmModule.forFeature([Payment, ReaderSubscription, Invoice, Tenant, User])],
  controllers: [ReaderPaymentsController, PaymentWebhookController],
  providers: [PaymentsService, RazorpayClient],
  exports: [PaymentsService],
})
export class PaymentsModule {}
