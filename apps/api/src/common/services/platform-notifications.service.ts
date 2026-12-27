import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { PlatformNotification } from '../../database/entities';

@Injectable()
export class PlatformNotificationsService {
  constructor(@InjectRepository(PlatformNotification) private readonly notifications: Repository<PlatformNotification>) {}

  async create(input: {
    type: string; title: string; message: string; severity?: 'info' | 'warning' | 'critical' | 'success';
    tenantId?: string | null; metadata?: Record<string, unknown>;
  }): Promise<PlatformNotification> {
    return this.notifications.save(this.notifications.create({
      type: input.type.slice(0, 60),
      title: input.title.slice(0, 200),
      message: input.message.slice(0, 1000),
      severity: input.severity ?? 'info',
      tenantId: input.tenantId ?? null,
      metadata: input.metadata ?? null,
      readAt: null,
    }));
  }

  /** Creates at most one notification per type/tenant per day (reminder-style alerts). */
  async createDaily(input: Parameters<PlatformNotificationsService['create']>[0]): Promise<PlatformNotification | null> {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    const existing = await this.notifications.findOne({
      where: { type: input.type, tenantId: input.tenantId ?? null, createdAt: MoreThan(since) } as never,
    });
    if (existing) return null;
    return this.create(input);
  }

  async list(params: { unread?: boolean; limit?: number } = {}) {
    const limit = Math.min(200, Math.max(1, params.limit ?? 50));
    const qb = this.notifications.createQueryBuilder('n').orderBy('n.created_at', 'DESC').take(limit);
    if (params.unread) qb.where('n.read_at IS NULL');
    const [items, unread] = await Promise.all([
      qb.getMany(),
      this.notifications.count({ where: { readAt: null as never } }),
    ]);
    return { items, unread };
  }

  async markRead(id?: string): Promise<{ ok: boolean }> {
    if (id) await this.notifications.update(id, { readAt: new Date() });
    else await this.notifications.createQueryBuilder().update().set({ readAt: new Date() }).where('read_at IS NULL').execute();
    return { ok: true };
  }
}
