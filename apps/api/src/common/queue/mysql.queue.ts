import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from '../../database/entities';
import type { EnqueueOptions, JobQueue, QueueStats } from './queue.interface';

@Injectable()
export class MysqlQueue implements JobQueue {
  readonly driver = 'mysql' as const;

  constructor(@InjectRepository(Job) private readonly jobs: Repository<Job>) {}

  async enqueue(type: string, payload: Record<string, unknown>, options: EnqueueOptions): Promise<{ id: string }> {
    const job = this.jobs.create({
      tenantId: options.tenantId,
      queue: options.queue ?? 'default',
      type,
      payload,
      status: 'queued',
      attempts: 0,
      maxAttempts: options.maxAttempts ?? 5,
      availableAt: new Date(Date.now() + (options.delayMs ?? 0)),
    });
    await this.jobs.save(job);
    return { id: job.id };
  }

  async stats(): Promise<QueueStats> {
    const rows = await this.jobs
      .createQueryBuilder('job')
      .select('job.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('job.status')
      .getRawMany<{ status: string; count: string }>();
    const result: QueueStats = { waiting: 0, active: 0, completed: 0, failed: 0 };
    for (const row of rows) {
      if (row.status === 'queued') result.waiting = Number(row.count);
      if (row.status === 'running') result.active = Number(row.count);
      if (row.status === 'completed') result.completed = Number(row.count);
      if (row.status === 'failed') result.failed = Number(row.count);
    }
    return result;
  }
}
