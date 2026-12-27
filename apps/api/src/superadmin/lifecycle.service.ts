import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { DomainProvisioningService } from '../common/services/domain-provisioning.service';
import { SubscriptionService } from './subscription.service';

/**
 * Scheduled SaaS lifecycle checks. Runs hourly:
 *  - subscription period end → past_due + grace → suspended (data is never deleted)
 *  - domain expiry → expired
 *  - SSL renewal reminders and renewal tracking
 */
@Injectable()
export class PlatformLifecycleService {
  private readonly logger = new Logger(PlatformLifecycleService.name);
  private running = false;

  constructor(
    private readonly subscriptions: SubscriptionService,
    private readonly domains: DomainProvisioningService,
    private readonly dataSource: DataSource,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async runHourly(): Promise<{ subscriptions: unknown; domains: unknown } | null> {
    if (process.env.DISABLE_LIFECYCLE_CRON === '1') return null;
    if (this.running) return null;
    this.running = true;
    try {
      const subscriptions = await this.subscriptions.expireSubscriptions();
      const domains = await this.domains.expireDomains();
      return { subscriptions, domains };
    } catch (error) {
      this.logger.warn('Lifecycle sweep failed: ' + (error instanceof Error ? error.message : String(error)));
      return null;
    } finally {
      this.running = false;
    }
  }

  /** Lightweight manifest for the health/system page. */
  async lastStatus() {
    const [pendingJobs] = await this.dataSource.query("SELECT COUNT(*) c FROM jobs WHERE status = 'failed'");
    return { failedJobs: Number(pendingJobs?.c ?? 0) };
  }
}
