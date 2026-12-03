import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment, ReaderSubscription, User } from '../database/entities';
import { TenantContextService } from '../common/context/tenant-context';
import { AuditService } from '../common/services/audit.service';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly context: TenantContextService,
    private readonly audit: AuditService,
    @InjectRepository(ReaderSubscription) private readonly subscriptions: Repository<ReaderSubscription>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  private get tenantId(): string { return this.context.getOrThrow().tenantId as string; }

  async overview() {
    const tenantId = this.tenantId;
    const [subscriptions, payments] = await Promise.all([
      this.subscriptions.find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 200 }),
      this.payments.find({ where: { tenantId }, order: { createdAt: 'DESC' }, take: 200 }),
    ]);
    const userIds = Array.from(new Set([...subscriptions.map((s) => s.userId), ...payments.filter((p) => p.userId).map((p) => p.userId as string)]));
    const users = userIds.length ? await this.users.find({ where: userIds.map((id) => ({ id, tenantId })) }) : [];
    const userMap = new Map(users.map((u) => [u.id, u]));
    const revenue = payments.filter((p) => p.status === 'captured' || p.status === 'paid').reduce((sum, p) => sum + Number(p.amount), 0);
    return {
      subscriptions: subscriptions.map((s) => ({ ...s, readerName: userMap.get(s.userId)?.name ?? 'Reader', readerEmail: userMap.get(s.userId)?.email ?? null })),
      payments: payments.map((p) => ({ ...p, readerName: p.userId ? userMap.get(p.userId)?.name ?? 'Reader' : null })),
      stats: {
        active: subscriptions.filter((s) => s.status === 'active' && s.endsAt > new Date()).length,
        total: subscriptions.length,
        revenue,
        captured: payments.filter((p) => p.status === 'captured' || p.status === 'paid').length,
      },
    };
  }

  async cancel(id: string) {
    const subscription = await this.subscriptions.findOne({ where: { id, tenantId: this.tenantId } });
    if (!subscription) return { ok: false };
    subscription.status = 'cancelled';
    await this.subscriptions.save(subscription);
    await this.audit.record('subscription.cancel', 'reader_subscription', id, {});
    return { ok: true };
  }
}
