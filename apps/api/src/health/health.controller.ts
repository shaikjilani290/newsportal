import { Controller, Get } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Public } from '../common/decorators/public.decorator';
import { TenantOptional } from '../common/decorators/platform.decorator';
import { AppConfigService } from '../config/app-config.service';
import { TenantContextService } from '../common/context/tenant-context';

@Controller('health')
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: AppConfigService,
    private readonly context: TenantContextService,
  ) {}

  @Public()
  @TenantOptional()
  @Get()
  async health() {
    const started = Date.now();
    let database = 'down';
    try {
      await this.dataSource.query('SELECT 1');
      database = 'up';
    } catch {
      database = 'down';
    }
    const storageDriver = this.config.value.STORAGE_DRIVER;
    const cacheDriver = this.config.value.CACHE_DRIVER;
    const queueDriver = this.config.value.QUEUE_DRIVER;
    return {
      status: database === 'up' ? 'ok' : 'degraded',
      service: 'api',
      version: '0.1.0',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - started,
      database,
      storageDriver,
      cacheDriver,
      queueDriver,
      tenant: this.context.get()?.tenant?.slug ?? null,
    };
  }
}
