import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export interface PublishedScheduledRow {
  id: string;
  tenantId: string;
  categoryId: string;
}

/**
 * Promotes scheduled articles to published once their scheduled time arrives.
 *
 * Before this service existed, `status='scheduled'` rows were stored with a
 * future `scheduled_at` but nothing ever moved them to `published`, so they
 * stayed invisible on the public site forever. The sweep is idempotent and
 * race-safe: a single conditional UPDATE (status='scheduled' AND
 * scheduled_at <= now) means two API instances or overlapping runs can never
 * publish the same row twice.
 *
 * The schedule runs every minute. `runOnce` is public so tests (and an
 * operator script) can trigger a sweep deterministically.
 */
@Injectable()
export class ScheduledPublishService {
  private readonly logger = new Logger(ScheduledPublishService.name);
  private running = false;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @Cron(CronExpression.EVERY_MINUTE, { name: 'scheduled-article-publish' })
  async handleCron(): Promise<void> {
    if (this.running) return;
    try {
      const count = await this.runOnce();
      if (count > 0) this.logger.log('Published ' + count + ' scheduled article(s)');
    } catch (error) {
      this.logger.error('Scheduled publish sweep failed: ' + (error as Error).message);
    }
  }

  /**
   * Publishes every due scheduled article and returns the affected row count.
   * `now` is injectable for deterministic tests.
   */
  async runOnce(now: Date = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const result = await this.dataSource.query(
        "UPDATE articles SET status = 'published', published_at = scheduled_at, scheduled_at = NULL, updated_at = UTC_TIMESTAMP(6) " +
          "WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?",
        [now],
      ) as { affectedRows?: number } | Array<{ affectedRows?: number }>;
      const meta = Array.isArray(result) ? result[0] : result;
      return Number(meta?.affectedRows ?? 0);
    } finally {
      this.running = false;
    }
  }
}
