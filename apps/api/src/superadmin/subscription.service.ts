import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import {
  Coupon, Plan, PlatformInvoice, PlatformPayment, Tenant, TenantSubscription,
} from '../database/entities';
import { AppConfigService } from '../config/app-config.service';
import { AuditService } from '../common/services/audit.service';
import { TenantResolverService } from '../common/tenant/tenant-resolver.service';
import { PlatformNotificationsService } from '../common/services/platform-notifications.service';
import { couponSchema, planSchema, subscriptionChangeSchema } from '@news/shared';

function addMonths(base: Date, months: number): Date {
  const result = new Date(base.getTime());
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

@Injectable()
export class SubscriptionService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly resolver: TenantResolverService,
    private readonly notifications: PlatformNotificationsService,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(TenantSubscription) private readonly subscriptions: Repository<TenantSubscription>,
    @InjectRepository(PlatformInvoice) private readonly invoices: Repository<PlatformInvoice>,
    @InjectRepository(PlatformPayment) private readonly payments: Repository<PlatformPayment>,
    @InjectRepository(Coupon) private readonly coupons: Repository<Coupon>,
  ) {}

  // ---------------------------------------------------------------------------
  // Plans
  // ---------------------------------------------------------------------------

  async listPlans() {
    return this.plans.find({ order: { priceMonthly: 'ASC' } });
  }

  async updatePlan(code: string, body: unknown) {
    const data = planSchema.partial().parse(body);
    const plan = await this.plans.findOne({ where: { code } });
    if (!plan) throw new NotFoundException('Plan not found');
    Object.assign(plan, data);
    await this.plans.save(plan);
    await this.audit.record('platform.plan.update', 'plan', plan.id, { code });
    return plan;
  }

  // ---------------------------------------------------------------------------
  // Coupons
  // ---------------------------------------------------------------------------

  async listCoupons() {
    return this.coupons.find({ order: { createdAt: 'DESC' } });
  }

  async createCoupon(body: unknown) {
    const data = couponSchema.parse(body);
    if (await this.coupons.findOne({ where: { code: data.code } })) throw new BadRequestException('A coupon with this code already exists');
    if (!data.percentOff && !data.amountOff) throw new BadRequestException('Set a percentage or a fixed discount amount');
    const coupon = await this.coupons.save(this.coupons.create({
      code: data.code, description: data.description ?? null, percentOff: data.percentOff, amountOff: data.amountOff,
      appliesToPlan: data.appliesToPlan ?? null, maxRedemptions: data.maxRedemptions ?? null,
      startsAt: data.startsAt ? new Date(data.startsAt) : null, expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      isActive: data.isActive,
    }));
    await this.audit.record('platform.coupon.create', 'coupon', coupon.id, { code: coupon.code });
    return coupon;
  }

  async updateCoupon(id: string, body: unknown) {
    const coupon = await this.coupons.findOne({ where: { id } });
    if (!coupon) throw new NotFoundException('Coupon not found');
    const data = couponSchema.partial().parse(body);
    if (data.code && data.code !== coupon.code) {
      if (await this.coupons.findOne({ where: { code: data.code } })) throw new BadRequestException('A coupon with this code already exists');
      coupon.code = data.code;
    }
    if (data.description !== undefined) coupon.description = data.description ?? null;
    if (data.percentOff !== undefined) coupon.percentOff = data.percentOff;
    if (data.amountOff !== undefined) coupon.amountOff = data.amountOff;
    if (data.appliesToPlan !== undefined) coupon.appliesToPlan = data.appliesToPlan ?? null;
    if (data.maxRedemptions !== undefined) coupon.maxRedemptions = data.maxRedemptions ?? null;
    if (data.startsAt !== undefined) coupon.startsAt = data.startsAt ? new Date(data.startsAt) : null;
    if (data.expiresAt !== undefined) coupon.expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
    if (data.isActive !== undefined) coupon.isActive = data.isActive;
    await this.coupons.save(coupon);
    await this.audit.record('platform.coupon.update', 'coupon', coupon.id, { code: coupon.code });
    return coupon;
  }

  async removeCoupon(id: string) {
    const coupon = await this.coupons.findOne({ where: { id } });
    if (!coupon) throw new NotFoundException('Coupon not found');
    await this.coupons.remove(coupon);
    await this.audit.record('platform.coupon.delete', 'coupon', id, { code: coupon.code });
    return { ok: true };
  }

  private async resolveCoupon(code: string | undefined | null, planCode: string, amount: number): Promise<{ coupon: Coupon | null; discount: number }> {
    if (!code) return { coupon: null, discount: 0 };
    const coupon = await this.coupons.findOne({ where: { code: code.toUpperCase() } });
    if (!coupon || !coupon.isActive) throw new BadRequestException('Coupon code is not valid');
    const now = new Date();
    if (coupon.startsAt && coupon.startsAt > now) throw new BadRequestException('Coupon is not active yet');
    if (coupon.expiresAt && coupon.expiresAt < now) throw new BadRequestException('Coupon has expired');
    if (coupon.appliesToPlan && coupon.appliesToPlan !== planCode) throw new BadRequestException('Coupon does not apply to this plan');
    if (coupon.maxRedemptions !== null && coupon.redeemed >= coupon.maxRedemptions) throw new BadRequestException('Coupon redemption limit reached');
    const discount = coupon.percentOff > 0 ? Math.round((amount * coupon.percentOff) / 100) : Math.min(amount, coupon.amountOff);
    return { coupon, discount };
  }

  // ---------------------------------------------------------------------------
  // Invoices + payments
  // ---------------------------------------------------------------------------

  private invoiceNumber(prefix = 'NP'): string {
    return prefix + '-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + randomBytes(3).toString('hex').toUpperCase();
  }

  private async createInvoiceAndPayment(input: {
    tenantId: string; subscriptionId: string | null; interval: string; amount: number; discount: number;
    periodStart: Date; periodEnd: Date; description: string; actorId?: string | null; markPaid: boolean;
    metadata?: Record<string, unknown>;
  }): Promise<{ invoice: PlatformInvoice | null; payment: PlatformPayment | null }> {
    const total = Math.max(0, input.amount - input.discount);
    if (input.amount <= 0) return { invoice: null, payment: null };
    const prefixSetting = await this.dataSource.query("SELECT value FROM platform_settings WHERE `key` = 'invoicePrefix' LIMIT 1");
    let prefix = 'NP';
    try {
      const raw = prefixSetting?.[0]?.value;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (typeof parsed === 'string' && /^[A-Z0-9-]{1,12}$/.test(parsed)) prefix = parsed;
    } catch { /* keep default */ }
    const now = new Date();
    const invoice = await this.invoices.save(this.invoices.create({
      tenantId: input.tenantId, subscriptionId: input.subscriptionId, number: this.invoiceNumber(prefix),
      interval: input.interval, status: input.markPaid ? 'paid' : 'issued', amount: input.amount,
      discountAmount: input.discount, gstAmount: 0, totalAmount: total, currency: 'INR',
      periodStart: input.periodStart, periodEnd: input.periodEnd, dueAt: now,
      paidAt: input.markPaid ? now : null,
      lineItems: [{ description: input.description, amount: input.amount, discount: input.discount }],
      notes: input.markPaid ? 'Paid via manual platform billing' : 'Payment pending',
    }));
    let payment: PlatformPayment | null = null;
    if (input.markPaid && total > 0) {
      payment = await this.payments.save(this.payments.create({
        tenantId: input.tenantId, invoiceId: invoice.id, subscriptionId: input.subscriptionId,
        provider: 'manual', providerPaymentId: 'pay-' + invoice.id.slice(0, 8) + '-' + now.getTime(),
        idempotencyKey: 'subscription-invoice-' + invoice.id, amount: total, currency: 'INR', status: 'captured',
        metadata: { ...(input.metadata ?? {}), actorId: input.actorId ?? null },
      }));
    }
    return { invoice, payment };
  }

  // ---------------------------------------------------------------------------
  // Subscription changes, renewals, grace and suspension
  // ---------------------------------------------------------------------------

  async changePlan(tenantId: string, body: unknown, actorId: string | null = null, options: { onboarding?: boolean } = {}) {
    const data = subscriptionChangeSchema.parse(body);
    const tenant = await this.tenants.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    const plan = await this.plans.findOne({ where: { code: data.planCode } });
    if (!plan) throw new NotFoundException('Plan not found');
    if (!plan.isActive && plan.code !== tenant.planCode) throw new BadRequestException('Plan is not active');
    const now = new Date();
    const interval = data.interval;
    const months = data.months ?? (interval === 'yearly' ? 12 : 1);
    const periodEnd = addMonths(now, months);
    const listAmount = interval === 'yearly' ? Math.round(plan.priceYearly * (months / 12)) : plan.priceMonthly * months;
    const startTrial = data.startTrial ?? (options.onboarding ? plan.trialDays > 0 : false);
    const trialEnd = startTrial ? addMonths(now, 0) : null;
    if (startTrial && trialEnd) trialEnd.setUTCDate(trialEnd.getUTCDate() + plan.trialDays);
    const billingAmount = startTrial ? 0 : listAmount;
    const { coupon, discount } = await this.resolveCoupon(data.couponCode, plan.code, billingAmount);

    // Close any previous current subscription; history is kept.
    await this.subscriptions.update({ tenantId, status: 'active' }, { status: 'replaced', cancelledAt: now });
    await this.subscriptions.update({ tenantId, status: 'trialing' }, { status: 'replaced', cancelledAt: now });
    await this.subscriptions.update({ tenantId, status: 'past_due' }, { status: 'replaced', cancelledAt: now });

    const subscription = await this.subscriptions.save(this.subscriptions.create({
      tenantId, planCode: plan.code, interval, provider: 'manual',
      status: startTrial ? 'trialing' : 'active',
      amount: startTrial ? 0 : Math.max(0, billingAmount - discount),
      couponCode: coupon?.code ?? null, discountAmount: discount, autoRenew: true,
      trialEndsAt: startTrial ? trialEnd : null,
      currentPeriodStart: now, currentPeriodEnd: startTrial && trialEnd ? trialEnd : periodEnd,
      graceEndsAt: null,
      metadata: { changedBy: actorId, listAmount, interval, months, onboarding: Boolean(options.onboarding) },
    }));
    if (coupon) { coupon.redeemed += 1; await this.coupons.save(coupon); }

    let invoice: PlatformInvoice | null = null;
    let payment: PlatformPayment | null = null;
    if (!startTrial) {
      const result = await this.createInvoiceAndPayment({
        tenantId, subscriptionId: subscription.id, interval, amount: billingAmount, discount,
        periodStart: now, periodEnd: subscription.currentPeriodEnd ?? periodEnd, description: plan.name + ' plan (' + interval + ')',
        actorId, markPaid: data.markPaid !== false, metadata: { planCode: plan.code, couponCode: coupon?.code ?? null },
      });
      invoice = result.invoice;
      payment = result.payment;
      if (data.markPaid === false && invoice) { subscription.amount = invoice.totalAmount; await this.subscriptions.save(subscription); }
      else if (invoice) { subscription.amount = invoice.totalAmount; await this.subscriptions.save(subscription); }
    }

    tenant.planCode = plan.code;
    tenant.planId = plan.id;
    tenant.planInterval = interval;
    tenant.trialEndsAt = startTrial ? trialEnd : null;
    if (options.onboarding) { tenant.onboardingStep = Math.max(tenant.onboardingStep, 3); }
    else if (startTrial) tenant.status = 'trial';
    else if (tenant.status !== 'onboarding') { tenant.status = 'active'; tenant.suspendedAt = null; tenant.suspensionReason = null; }
    await this.tenants.save(tenant);
    this.resolver.invalidate();
    await this.audit.record('platform.tenant.plan', 'tenant', tenantId, { planCode: plan.code, interval, coupon: coupon?.code ?? null, startTrial, actorId });
    return { ok: true, planCode: plan.code, interval, subscription, invoice, payment, tenant: { id: tenant.id, status: tenant.status, planCode: tenant.planCode } };
  }

  async renewSubscription(idOrTenantId: string, actorId: string | null = null, options: { markPaid?: boolean } = {}) {
    let subscription = await this.subscriptions.findOne({ where: { id: idOrTenantId } });
    if (!subscription) subscription = await this.subscriptions.findOne({ where: { tenantId: idOrTenantId }, order: { createdAt: 'DESC' } });
    if (!subscription) throw new NotFoundException('Subscription not found');
    const tenant = await this.tenants.findOne({ where: { id: subscription.tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    const plan = await this.plans.findOne({ where: { code: subscription.planCode } });
    if (!plan) throw new NotFoundException('Plan not found');
    const now = new Date();
    const interval = subscription.interval || 'monthly';
    const months = interval === 'yearly' ? 12 : 1;
    const base = subscription.currentPeriodEnd && subscription.currentPeriodEnd > now ? subscription.currentPeriodEnd : now;
    const periodEnd = addMonths(base, months);
    const amount = interval === 'yearly' ? plan.priceYearly || plan.priceMonthly * 12 : plan.priceMonthly;
    const markPaid = options.markPaid !== false;

    const previousStatus = subscription.status;
    subscription.status = markPaid ? 'active' : 'past_due';
    subscription.trialEndsAt = null;
    subscription.currentPeriodStart = base;
    subscription.currentPeriodEnd = periodEnd;
    subscription.graceEndsAt = null;
    subscription.suspendedAt = null;
    subscription.cancelledAt = null;
    subscription.amount = amount;
    await this.subscriptions.save(subscription);

    const { invoice, payment } = await this.createInvoiceAndPayment({
      tenantId: tenant.id, subscriptionId: subscription.id, interval, amount, discount: 0,
      periodStart: base, periodEnd, description: plan.name + ' plan renewal (' + interval + ')',
      actorId, markPaid, metadata: { renewal: true, previousStatus },
    });
    tenant.planCode = plan.code;
    tenant.planId = plan.id;
    tenant.planInterval = interval;
    tenant.trialEndsAt = null;
    if (markPaid) { tenant.status = 'active'; tenant.suspendedAt = null; tenant.suspensionReason = null; }
    await this.tenants.save(tenant);
    this.resolver.invalidate();
    await this.audit.record('platform.subscription.renew', 'tenant', tenant.id, { subscriptionId: subscription.id, interval, amount, markPaid, actorId });
    await this.notifications.create({
      type: 'subscription.renewed', severity: 'success', tenantId: tenant.id,
      title: 'Subscription renewed: ' + tenant.name,
      message: plan.name + ' (' + interval + ') renewed until ' + periodEnd.toISOString().slice(0, 10) + '.',
      metadata: { subscriptionId: subscription.id, invoiceId: invoice?.id ?? null },
    });
    return { ok: true, subscription, invoice, payment, tenant: { id: tenant.id, status: tenant.status } };
  }

  async cancelSubscription(idOrTenantId: string, actorId: string | null = null) {
    let subscription = await this.subscriptions.findOne({ where: { id: idOrTenantId } });
    if (!subscription) subscription = await this.subscriptions.findOne({ where: { tenantId: idOrTenantId }, order: { createdAt: 'DESC' } });
    if (!subscription) throw new NotFoundException('Subscription not found');
    subscription.status = 'cancelled';
    subscription.cancelledAt = new Date();
    subscription.autoRenew = false;
    await this.subscriptions.save(subscription);
    await this.audit.record('platform.subscription.cancel', 'tenant', subscription.tenantId, { subscriptionId: subscription.id, actorId });
    return { ok: true, subscription };
  }

  async expireSubscriptions(): Promise<{ pastDue: number; suspended: number; expiringSoon: number }> {
    const now = new Date();
    const due = await this.subscriptions.createQueryBuilder('s')
      .where('s.status IN (:...statuses)', { statuses: ['active', 'trialing'] })
      .andWhere('s.current_period_end IS NOT NULL AND s.current_period_end < :now', { now })
      .take(200)
      .getMany();
    let pastDue = 0;
    let suspended = 0;
    for (const subscription of due) {
      const plan = await this.plans.findOne({ where: { code: subscription.planCode } });
      const graceDays = plan?.graceDays ?? 7;
      const graceEnd = addMonths(subscription.currentPeriodEnd ?? now, 0);
      graceEnd.setUTCDate(graceEnd.getUTCDate() + graceDays);
      subscription.status = 'past_due';
      subscription.graceEndsAt = graceEnd;
      await this.subscriptions.save(subscription);
      const tenant = await this.tenants.findOne({ where: { id: subscription.tenantId } });
      if (tenant && tenant.status !== 'onboarding') {
        tenant.status = 'past_due';
        await this.tenants.save(tenant);
      }
      await this.audit.record('platform.subscription.past_due', 'tenant', subscription.tenantId, { subscriptionId: subscription.id, graceEndsAt: graceEnd });
      await this.notifications.createDaily({
        type: 'subscription.grace_started', severity: 'warning', tenantId: subscription.tenantId,
        title: 'Subscription payment pending' + (tenant ? ': ' + tenant.name : ''),
        message: 'The subscription period ended. A grace period is active until ' + graceEnd.toISOString().slice(0, 10) + '. Tenant data is kept.',
        metadata: { subscriptionId: subscription.id },
      });
      pastDue += 1;
    }

    const graceOver = await this.subscriptions.createQueryBuilder('s')
      .where('s.status = :status', { status: 'past_due' })
      .andWhere('s.grace_ends_at IS NOT NULL AND s.grace_ends_at < :now', { now })
      .take(200)
      .getMany();
    for (const subscription of graceOver) {
      subscription.status = 'suspended';
      subscription.suspendedAt = now;
      await this.subscriptions.save(subscription);
      const tenant = await this.tenants.findOne({ where: { id: subscription.tenantId } });
      if (tenant) {
        tenant.status = 'suspended';
        tenant.suspendedAt = now;
        tenant.suspensionReason = 'Subscription grace period ended';
        await this.tenants.save(tenant);
      }
      await this.audit.record('platform.subscription.suspended', 'tenant', subscription.tenantId, { subscriptionId: subscription.id, dataKept: true });
      await this.notifications.create({
        type: 'subscription.suspended', severity: 'critical', tenantId: subscription.tenantId,
        title: 'Tenant suspended after grace period' + (tenant ? ': ' + tenant.name : ''),
        message: 'The subscription grace period ended. The public site is suspended. Tenant data is preserved.',
        metadata: { subscriptionId: subscription.id },
      });
      suspended += 1;
    }
    if (pastDue + suspended > 0) this.resolver.invalidate();

    const window = new Date(now.getTime() + 30 * 86400000);
    const expiring = await this.subscriptions.createQueryBuilder('s')
      .where('s.status IN (:...statuses)', { statuses: ['active', 'trialing'] })
      .andWhere('s.current_period_end IS NOT NULL AND s.current_period_end >= :now AND s.current_period_end <= :window', { now, window })
      .getMany();
    let expiringSoon = 0;
    for (const subscription of expiring) {
      const created = await this.notifications.createDaily({
        type: 'subscription.expiring', severity: 'warning', tenantId: subscription.tenantId,
        title: 'Subscription expiring soon',
        message: 'Subscription ' + subscription.planCode + ' ends on ' + (subscription.currentPeriodEnd ? subscription.currentPeriodEnd.toISOString().slice(0, 10) : 'soon') + '.',
        metadata: { subscriptionId: subscription.id },
      });
      if (created) expiringSoon += 1;
    }
    return { pastDue, suspended, expiringSoon };
  }

  async addStorage(tenantId: string, gb: number, actorId: string | null = null) {
    const tenant = await this.tenants.findOne({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    const amount = Math.max(0, Math.min(1000, Math.floor(gb) || 0));
    tenant.extraStorageGb = amount;
    await this.tenants.save(tenant);
    await this.audit.record('platform.tenant.storage', 'tenant', tenantId, { extraStorageGb: amount, actorId });
    return { ok: true, extraStorageGb: tenant.extraStorageGb };
  }

  // ---------------------------------------------------------------------------
  // Lists + reports
  // ---------------------------------------------------------------------------

  async listSubscriptions(params: { status?: string; tenantId?: string } = {}) {
    const rows = await this.dataSource.query(
      'SELECT s.*, t.name tenant_name, t.slug tenant_slug, t.status tenant_status, t.primary_domain tenant_domain FROM tenant_subscriptions s JOIN tenants t ON t.id = s.tenant_id WHERE t.deleted_at IS NULL' +
      (params.tenantId ? ' AND s.tenant_id = ?' : '') +
      (params.status ? ' AND s.status = ?' : '') +
      ' ORDER BY s.created_at DESC LIMIT 300',
      [...(params.tenantId ? [params.tenantId] : []), ...(params.status ? [params.status] : [])],
    ) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: row.id, tenantId: row.tenant_id, tenantName: row.tenant_name, tenantSlug: row.tenant_slug,
      tenantStatus: row.tenant_status, tenantDomain: row.tenant_domain, planCode: row.plan_code,
      interval: row.interval, provider: row.provider, status: row.status, amount: Number(row.amount),
      discountAmount: Number(row.discount_amount ?? 0), couponCode: row.coupon_code, autoRenew: Boolean(row.auto_renew),
      trialEndsAt: row.trial_ends_at, currentPeriodStart: row.current_period_start, currentPeriodEnd: row.current_period_end,
      graceEndsAt: row.grace_ends_at, suspendedAt: row.suspended_at, createdAt: row.created_at,
    }));
  }

  async listInvoices(params: { tenantId?: string; status?: string; limit?: number } = {}) {
    const limit = Math.min(500, Math.max(1, params.limit ?? 200));
    const rows = await this.dataSource.query(
      'SELECT i.*, t.name tenant_name, t.slug tenant_slug FROM platform_invoices i JOIN tenants t ON t.id = i.tenant_id WHERE 1 = 1' +
      (params.tenantId ? ' AND i.tenant_id = ?' : '') +
      (params.status ? ' AND i.status = ?' : '') +
      ' ORDER BY i.created_at DESC LIMIT ' + limit,
      [...(params.tenantId ? [params.tenantId] : []), ...(params.status ? [params.status] : [])],
    ) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: row.id, tenantId: row.tenant_id, tenantName: row.tenant_name, tenantSlug: row.tenant_slug,
      subscriptionId: row.subscription_id, number: row.number, interval: row.interval, status: row.status,
      amount: Number(row.amount), discountAmount: Number(row.discount_amount), gstAmount: Number(row.gst_amount),
      totalAmount: Number(row.total_amount), currency: row.currency, periodStart: row.period_start, periodEnd: row.period_end,
      dueAt: row.due_at, paidAt: row.paid_at, lineItems: row.line_items, notes: row.notes, createdAt: row.created_at,
    }));
  }

  async listPayments(params: { tenantId?: string; limit?: number } = {}) {
    const limit = Math.min(500, Math.max(1, params.limit ?? 200));
    const rows = await this.dataSource.query(
      'SELECT p.*, t.name tenant_name, t.slug tenant_slug, i.number invoice_number FROM platform_payments p JOIN tenants t ON t.id = p.tenant_id LEFT JOIN platform_invoices i ON i.id = p.invoice_id' +
      (params.tenantId ? ' WHERE p.tenant_id = ?' : '') +
      ' ORDER BY p.created_at DESC LIMIT ' + limit,
      params.tenantId ? [params.tenantId] : [],
    ) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: row.id, tenantId: row.tenant_id, tenantName: row.tenant_name, tenantSlug: row.tenant_slug,
      invoiceId: row.invoice_id, invoiceNumber: row.invoice_number, subscriptionId: row.subscription_id,
      provider: row.provider, providerPaymentId: row.provider_payment_id, amount: Number(row.amount),
      currency: row.currency, status: row.status, metadata: row.metadata, createdAt: row.created_at,
    }));
  }

  async markInvoicePaid(invoiceId: string, actorId: string | null = null) {
    const invoice = await this.invoices.findOne({ where: { id: invoiceId } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === 'paid') return { ok: true, invoice };
    const now = new Date();
    invoice.status = 'paid';
    invoice.paidAt = now;
    await this.invoices.save(invoice);
    if (invoice.totalAmount > 0) {
      await this.payments.save(this.payments.create({
        tenantId: invoice.tenantId, invoiceId: invoice.id, subscriptionId: invoice.subscriptionId,
        provider: 'manual', providerPaymentId: 'pay-' + invoice.id.slice(0, 8) + '-' + now.getTime(),
        idempotencyKey: 'invoice-paid-' + invoice.id, amount: invoice.totalAmount, currency: invoice.currency,
        status: 'captured', metadata: { actorId },
      }));
    }
    if (invoice.subscriptionId) {
      const subscription = await this.subscriptions.findOne({ where: { id: invoice.subscriptionId } });
      if (subscription && ['past_due', 'suspended', 'issued'].includes(subscription.status)) {
        subscription.status = 'active';
        subscription.suspendedAt = null;
        subscription.graceEndsAt = null;
        await this.subscriptions.save(subscription);
        const tenant = await this.tenants.findOne({ where: { id: subscription.tenantId } });
        if (tenant && tenant.status !== 'onboarding') { tenant.status = 'active'; tenant.suspendedAt = null; tenant.suspensionReason = null; await this.tenants.save(tenant); }
        this.resolver.invalidate();
      }
    }
    await this.audit.record('platform.invoice.paid', 'invoice', invoice.id, { actorId, totalAmount: invoice.totalAmount });
    return { ok: true, invoice };
  }

  async revenueReport() {
    const [summary, byPlan, monthly, invoices] = await Promise.all([
      this.dataSource.query(
        "SELECT " +
        "COALESCE(SUM(CASE WHEN status IN ('active','past_due') THEN CASE WHEN `interval` = 'yearly' THEN ROUND(amount / 12) ELSE amount END ELSE 0 END), 0) AS mrr, " +
        "COALESCE(SUM(CASE WHEN status IN ('active','past_due') THEN CASE WHEN `interval` = 'yearly' THEN amount ELSE amount * 12 END ELSE 0 END), 0) AS arr, " +
        "COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) AS activeSubscriptions, " +
        "COALESCE(SUM(CASE WHEN status = 'trialing' THEN 1 ELSE 0 END), 0) AS trialSubscriptions " +
        'FROM tenant_subscriptions',
      ),
      this.dataSource.query(
        "SELECT plan_code planCode, `interval`, COUNT(*) subscriptions, COALESCE(SUM(amount),0) amount FROM tenant_subscriptions WHERE status IN ('active','past_due') GROUP BY plan_code, `interval` ORDER BY amount DESC",
      ),
      this.dataSource.query(
        "SELECT DATE_FORMAT(paid_at, '%Y-%m') month, COALESCE(SUM(total_amount),0) collected, COUNT(*) invoices FROM platform_invoices WHERE status = 'paid' GROUP BY month ORDER BY month DESC LIMIT 12",
      ),
      this.dataSource.query("SELECT COALESCE(SUM(total_amount),0) collected, COUNT(*) paidInvoices FROM platform_invoices WHERE status = 'paid'"),
    ]);
    const row = summary[0] ?? {};
    const mrr = Number(row.mrr ?? 0);
    const arr = Number(row.arr ?? 0);
    const collected = Number(invoices[0]?.collected ?? 0);
    return {
      mrr, arr,
      activeSubscriptions: Number(row.activeSubscriptions ?? 0),
      trialSubscriptions: Number(row.trialSubscriptions ?? 0),
      collected,
      paidInvoices: Number(invoices[0]?.paidInvoices ?? 0),
      byPlan: (byPlan as Array<Record<string, unknown>>).map((item) => ({ planCode: item.planCode, interval: item.interval, subscriptions: Number(item.subscriptions), amount: Number(item.amount) })),
      monthly: (monthly as Array<Record<string, unknown>>).map((item) => ({ month: item.month, collected: Number(item.collected), invoices: Number(item.invoices) })).reverse(),
    };
  }

  async expiringSubscriptions(days = 30) {
    const now = new Date();
    const until = new Date(now.getTime() + days * 86400000);
    return this.dataSource.query(
      "SELECT s.id, s.tenant_id tenantId, s.plan_code planCode, s.interval, s.status, s.current_period_end currentPeriodEnd, t.name tenantName FROM tenant_subscriptions s JOIN tenants t ON t.id = s.tenant_id WHERE t.deleted_at IS NULL AND s.status IN ('active','trialing') AND s.current_period_end IS NOT NULL AND s.current_period_end >= ? AND s.current_period_end <= ? ORDER BY s.current_period_end ASC LIMIT 100",
      [now, until],
    );
  }
}

export { addMonths };
