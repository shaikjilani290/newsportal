import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { TenantContextService } from '../common/context/tenant-context';

@Injectable()
export class RevalidateService {
  private readonly logger = new Logger(RevalidateService.name);

  constructor(private readonly config: AppConfigService, private readonly context: TenantContextService) {}

  async tags(tags: string[], paths: string[] = []): Promise<void> {
    const tenant = this.context.get();
    if (!tenant?.tenant) return;
    try {
      await fetch(this.config.value.REVALIDATE_BASE_URL.replace(/\/$/, '') + '/api/revalidate', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-revalidate-secret': this.config.value.REVALIDATE_SECRET,
          'x-tenant-slug': tenant.tenant.slug,
        },
        body: JSON.stringify({ tags, paths }),
        signal: AbortSignal.timeout(4000),
      });
    } catch (error) {
      this.logger.warn('Revalidation failed: ' + (error as Error).message);
    }
  }
}
