import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHmac } from 'node:crypto';
import { Invoice, Payment, ReaderSubscription, Tenant, User } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { CryptoService } from '../common/services/crypto.service';
import { AppConfigService } from '../config/app-config.service';
import { JOB_QUEUE, type JobQueue } from '../common/queue/queue.interface';
import { RazorpayClient } from './razorpay.client';

export interface PurchasePlan {
  code: string;
  name: string;
  amount: number;
  days: number;
  currency: 'INR';
  description: string;
}

export const READER_PLANS: PurchasePlan[] = [
  { code: 'monthly', name: 'నెలవారీ ప్రీమియం', amount: 4900, days: 30, currency: 'INR', description: 'E-Paper డిజిటల్ ఎడిషన్, ప్రకటనలు లేని పాఠాలు' },
  { code: 'quarterly', name: 'త్రైమాసిక ప్రీమియం', amount: 12900, days: 90, currency: 'INR', description: 'మూడు నెలలు, 12% ఆదా' },
  { code: 'yearly', name: 'వార్షిక ప్రీమియం', amount: 39900, days: 365, currency: 'INR', description: 'ఒక సంవత్సరం, 32% ఆదా' },
];

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(ReaderSubscription) private readonly subscriptions: Repository<ReaderSubscription>,
    @InjectRepository(Invoice) private readonly invoices: Repository<Invoice>,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly context: TenantContextService,
    private readonly crypto: CryptoService,
    private readonly config: AppConfigService,
    private readonly razorpay: RazorpayClient,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  private get tenantId(): string { return this.context.getOrThrow().tenantId as string; }
  private get userId(): string { return this.context.currentUser().id ?? ''; }

  plans() {
    return { mockMode: this.razorpay.isMock, keyId: this.razorpay.keyId, currency: 'INR', plans: READER_PLANS };
  }

  private planFor(code: string): PurchasePlan {
    const plan = READER_PLANS.find((item) => item.code === code);
    if (!plan) throw new BadRequestException('Unknown subscription plan');
    return plan;
  }

  async checkout(planCode: string) {
    const plan = this.planFor(planCode);
    const tenantId = this.tenantId;
    const user = await this.users.findOne({ where: { id: this.userId } });
    if (!user) throw new NotFoundException('Reader account not found');
    const existing = await this.subscriptions.findOne({ where: { tenantId, userId: this.userId, status: 'active' }, order: { endsAt: 'DESC' } });
    if (existing && existing.endsAt > new Date()) {
      throw new BadRequestException('An active subscription already exists. It will be extended after purchase.');
    }
    const idempotencyKey = 'sub:' + tenantId + ':' + this.userId + ':' + plan.code + ':' + Date.now();
    const payment = await this.payments.save(this.payments.create({
      tenantId, userId: this.userId, provider: 'razorpay', idempotencyKey,
      amount: plan.amount, currency: plan.currency, status: 'created',
      payload: { planCode: plan.code, mode: this.razorpay.isMock ? 'mock' : this.razorpay.mode },
    }));
    const receipt = 'rcpt_' + payment.id.replace(/-/g, '').slice(0, 28);
    const order = await this.razorpay.createOrder({
      amount: plan.amount, currency: plan.currency, receipt,
      notes: { tenantId, userId: this.userId, planCode: plan.code, paymentId: payment.id },
    });
    payment.providerPaymentId = null;
    payment.payload = { ...(payment.payload ?? {}), orderId: order.id, receipt };
    await this.payments.save(payment);
    return {
      paymentId: payment.id,
      orderId: order.id,
      amount: plan.amount,
      currency: plan.currency,
      keyId: this.razorpay.keyId,
      mockMode: this.razorpay.isMock,
      plan,
      prefill: { name: user.name, email: user.email },
      /** Server-computed signature so mock mode never trusts the browser. */
      mockSignature: this.razorpay.isMock ? this.crypto.hmac(order.id + '|' + payment.id) : null,
    };
  }

  async verify(razorpayOrderId: string, razorpayPaymentId: string, signature: string) {
    const amount = await this.validateSignature(razorpayOrderId, razorpayPaymentId, signature);
    const payment = await this.markPaid(razorpayOrderId, razorpayPaymentId, amount);
    return { ok: true, invoiceNumber: payment.invoiceNumber ?? null };
  }

  private async validateSignature(orderId: string, paymentId: string, signature: string): Promise<number> {
    const rows = await this.payments.createQueryBuilder('p')
      .where('p.tenant_id = :tenantId', { tenantId: this.tenantId })
      .andWhere("JSON_UNQUOTE(JSON_EXTRACT(p.payload, '$.orderId')) = :orderId", { orderId })
      .getMany();
    const target = rows[0];
    if (!target) throw new NotFoundException('Payment order not found');
    if (target.userId && target.userId !== this.userId) throw new BadRequestException('Payment belongs to another reader');
    if (target.status === 'captured') return target.amount;
    const expected = this.razorpay.isMock
      ? this.crypto.hmac(orderId + '|' + target.id)
      : createHmac('sha256', this.config.value.RAZORPAY_KEY_SECRET).update(orderId + '|' + paymentId).digest('hex');
    if (!this.crypto.safeEqual(expected, signature)) {
      throw new BadRequestException('Payment signature verification failed');
    }
    return target.amount;
  }

  async markPaid(orderId: string, providerPaymentId: string, amountReceived: number, source = 'checkout'): Promise<{ invoiceNumber: string | null }> {
    const rows = await this.payments.createQueryBuilder('p')
      .where('p.tenant_id = :tenantId', { tenantId: this.tenantId })
      .andWhere("JSON_UNQUOTE(JSON_EXTRACT(p.payload, '$.orderId')) = :orderId", { orderId })
      .getMany();
    const payment = rows[0];
    if (!payment) throw new NotFoundException('Payment record not found');
    if (payment.status === 'captured') {
      const invoice = await this.invoices.findOne({ where: { tenantId: payment.tenantId, paymentId: payment.id } });
      return { invoiceNumber: invoice?.number ?? null };
    }
    if (amountReceived !== payment.amount) {
      payment.status = 'amount_mismatch';
      payment.payload = { ...(payment.payload ?? {}), amountReceived, providerPaymentId };
      await this.payments.save(payment);
      throw new BadRequestException('Paid amount does not match the order');
    }
    await this.activateSubscription(payment);
    payment.status = 'captured';
    payment.providerPaymentId = providerPaymentId;
    payment.payload = { ...(payment.payload ?? {}), source, capturedAt: new Date().toISOString() };
    await this.payments.save(payment);
    const invoice = await this.issueInvoice(payment);
    return { invoiceNumber: invoice.number };
  }

  private async activateSubscription(payment: Payment): Promise<void> {
    const planCode = String((payment.payload ?? {}).planCode ?? 'monthly');
    const plan = READER_PLANS.find((item) => item.code === planCode) ?? READER_PLANS[0];
    const now = new Date();
    const current = await this.subscriptions.findOne({ where: { tenantId: payment.tenantId, userId: payment.userId ?? undefined, status: 'active' }, order: { endsAt: 'DESC' } });
    const startsAt = current && current.endsAt > now ? current.endsAt : now;
    const endsAt = new Date(startsAt.getTime() + plan.days * 24 * 60 * 60 * 1000);
    if (current && current.endsAt > now) {
      current.status = 'extended';
      await this.subscriptions.save(current);
    }
    const subscription = await this.subscriptions.save(this.subscriptions.create({
      tenantId: payment.tenantId, userId: payment.userId ?? '', status: 'active',
      amount: payment.amount, startsAt, endsAt, razorpayPaymentId: payment.providerPaymentId,
    }));
    payment.subscriptionId = subscription.id;
    await this.payments.save(payment);
  }

  private async issueInvoice(payment: Payment): Promise<Invoice> {
    const existing = await this.invoices.findOne({ where: { tenantId: payment.tenantId, paymentId: payment.id } });
    if (existing) return existing;
    const gstPercent = this.config.value.PLATFORM_GST_PERCENT;
    const taxable = Math.round((payment.amount * 100) / (100 + gstPercent));
    const invoice = await this.invoices.save(this.invoices.create({
      tenantId: payment.tenantId,
      paymentId: payment.id,
      number: await this.nextInvoiceNumber(payment.tenantId),
      amount: payment.amount,
      gstAmount: payment.amount - taxable,
      status: 'issued',
    }));
    await this.queue.enqueue('invoice.generate', { invoiceId: invoice.id, tenantId: payment.tenantId, paymentId: payment.id }, { tenantId: payment.tenantId });
    return invoice;
  }

  private async nextInvoiceNumber(tenantId: string): Promise<string> {
    const tenant = await this.tenants.findOne({ where: { id: tenantId } });
    const year = new Date().getFullYear();
    const count = await this.invoices.count({ where: { tenantId } });
    return (tenant?.slug ?? 'tenant').toUpperCase() + '/INV/' + year + '/' + String(count + 1).padStart(6, '0');
  }

  async invoice(invoiceId: string) {
    const invoice = await this.invoices.findOne({ where: { tenantId: this.tenantId, id: invoiceId } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    const payment = invoice.paymentId ? await this.payments.findOne({ where: { tenantId: this.tenantId, id: invoice.paymentId } }) : null;
    if (payment?.userId && payment.userId !== this.userId) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  async myInvoices() {
    const rows = await this.payments.find({ where: { tenantId: this.tenantId, userId: this.userId }, order: { createdAt: 'DESC' }, take: 50 });
    if (!rows.length) return [];
    const invoices = await this.invoices.find({ where: { tenantId: this.tenantId, paymentId: rows[0].id } });
    const byPayment = new Map(invoices.map((invoice) => [invoice.paymentId, invoice]));
    return rows.map((payment) => ({
      paymentId: payment.id, amount: payment.amount, currency: payment.currency, status: payment.status,
      createdAt: payment.createdAt, invoice: byPayment.get(payment.id) ?? null,
    }));
  }

  /**
   * Provider webhook. Verified with the webhook secret, then applied idempotently
   * using the Razorpay event id stored on the payment payload.
   */
  async handleWebhook(rawBody: string, signature: string | undefined, eventId: string | undefined) {
    if (!signature) throw new BadRequestException('Missing webhook signature');
    const expected = createHmac('sha256', this.config.value.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
    if (!this.crypto.safeEqual(expected, signature)) throw new BadRequestException('Invalid webhook signature');
    let event: { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; status?: string } } } };
    try { event = JSON.parse(rawBody); } catch { throw new BadRequestException('Malformed webhook payload'); }
    const salt = 'webhook:' + (eventId ?? this.crypto.sha256(rawBody));
    const entity = event.payload?.payment?.entity;
    if (!entity?.order_id || !entity.id) return { ok: true, ignored: true };
    if (event.event !== 'payment.captured' && event.event !== 'order.paid') return { ok: true, ignored: true };
    const rows = await this.payments.createQueryBuilder('p')
      .where("JSON_UNQUOTE(JSON_EXTRACT(p.payload, '$.orderId')) = :orderId", { orderId: entity.order_id })
      .getMany();
    const payment = rows[0];
    if (!payment) return { ok: true, ignored: true, reason: 'unknown_order' };
    const processed: string[] = Array.isArray((payment.payload ?? {})['webhookEventIds']) ? (payment.payload ?? {})['webhookEventIds'] as string[] : [];
    if (processed.includes(salt) || payment.status === 'captured') return { ok: true, duplicate: true };
    if (payment.providerPaymentId && payment.providerPaymentId !== entity.id) {
      this.logger.warn('Webhook payment id mismatch for ' + payment.id);
      return { ok: true, ignored: true, reason: 'payment_mismatch' };
    }
    try {
      if ((entity.amount ?? 0) !== payment.amount) {
        payment.status = 'amount_mismatch';
        await this.payments.save(payment);
        return { ok: true, applied: false, reason: 'amount_mismatch' };
      }
      payment.providerPaymentId = entity.id;
      await this.payments.save(payment);
      await this.markPaid(entity.order_id, entity.id, payment.amount, 'webhook');
      const fresh = await this.payments.findOne({ where: { id: payment.id } });
      if (fresh) {
        fresh.payload = { ...(fresh.payload ?? {}), webhookEventIds: [...processed, salt].slice(-20) };
        await this.payments.save(fresh);
      }
      return { ok: true, applied: true };
    } catch (error) {
      this.logger.error('Webhook processing failed: ' + (error as Error).message);
      throw error;
    }
  }

  async processInvoice(invoiceId: string): Promise<Record<string, unknown>> {
    const invoice = await this.invoices.findOne({ where: { id: invoiceId } });
    if (!invoice) throw new Error('Invoice not found');
    return { invoiceId: invoice.id, number: invoice.number, status: invoice.status };
  }
}