import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { AppConfigService } from '../../config/app-config.service';
import type { EnqueueOptions, JobQueue, QueueStats } from './queue.interface';

@Injectable()
export class RedisQueue implements JobQueue, OnModuleDestroy {
  readonly driver = 'redis' as const;
  private readonly connection: Redis;
  private readonly queues = new Map<string, Queue>();

  constructor(private readonly config: AppConfigService) {
    this.connection = new Redis(config.value.REDIS_URL, { maxRetriesPerRequest: null });
  }

  private queueName(tenantId: string | null, name: string): string {
    return 'tenant:' + (tenantId ?? 'platform') + ':' + name;
  }

  private queue(name: string): Queue {
    let queue = this.queues.get(name);
    if (!queue) {
      queue = new Queue(name, { connection: this.connection });
      this.queues.set(name, queue);
    }
    return queue;
  }

  async enqueue(type: string, payload: Record<string, unknown>, options: EnqueueOptions): Promise<{ id: string }> {
    const name = this.queueName(options.tenantId, options.queue ?? 'default');
    const job = await this.queue(name).add(type, { ...payload, tenantId: options.tenantId }, {
      delay: options.delayMs ?? 0,
      attempts: options.maxAttempts ?? this.config.value.QUEUE_MAX_ATTEMPTS,
      backoff: { type: 'exponential', delay: 3000 },
      removeOnComplete: 500,
      removeOnFail: 1000,
    });
    return { id: String(job.id) };
  }

  async stats(): Promise<QueueStats> {
    const result: QueueStats = { waiting: 0, active: 0, completed: 0, failed: 0 };
    for (const queue of this.queues.values()) {
      const counts = await queue.getJobCounts('waiting', 'active', 'completed', 'failed');
      result.waiting += counts.waiting ?? 0;
      result.active += counts.active ?? 0;
      result.completed += counts.completed ?? 0;
      result.failed += counts.failed ?? 0;
    }
    return result;
  }

  async onModuleDestroy(): Promise<void> {
    for (const queue of this.queues.values()) await queue.close();
    await this.connection.quit();
  }
}
