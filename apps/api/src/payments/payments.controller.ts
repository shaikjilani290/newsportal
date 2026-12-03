import { BadRequestException, Body, Controller, Get, Headers, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { PaymentsService } from './payments.service';

@Controller('reader/payments')
export class ReaderPaymentsController {
  constructor(private readonly service: PaymentsService) {}

  @Get('plans')
  plans() { return this.service.plans(); }

  @Post('checkout')
  checkout(@Body() body: { planCode?: string }) {
    return this.service.checkout(body.planCode ?? 'monthly');
  }

  @Post('verify')
  verify(@Body() body: { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string }) {
    if (!body.razorpay_order_id || !body.razorpay_payment_id || !body.razorpay_signature) {
      throw new BadRequestException('Payment verification fields are required');
    }
    return this.service.verify(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature);
  }

  @Get('invoices')
  invoices() { return this.service.myInvoices(); }

  @Get('invoices/:id')
  invoice(@Param('id') id: string) { return this.service.invoice(id); }
}

@Controller('public/payments')
@Public()
export class PaymentWebhookController {
  constructor(private readonly service: PaymentsService) {}

  @Post('razorpay/webhook')
  webhook(@Req() req: Request & { rawBody?: Buffer }, @Headers('x-razorpay-signature') signature?: string, @Headers('x-razorpay-event-id') eventId?: string) {
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    return this.service.handleWebhook(raw.toString('utf8'), signature, eventId);
  }
}
