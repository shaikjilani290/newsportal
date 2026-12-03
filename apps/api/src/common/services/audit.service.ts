import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from '../../database/entities';
import { TenantContextService } from '../context/tenant-context';

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>,
    private readonly context: TenantContextService,
  ) {}

  async record(action: string, entityType?: string, entityId?: string, metadata?: Record<string, unknown>, ip?: string): Promise<void> {
    const ctx = this.context.get();
    await this.logs.insert({
      tenantId: ctx?.tenantId ?? null,
      userId: ctx?.userId ?? null,
      action,
      entityType: entityType ?? null,
      entityId: entityId ?? null,
      ip: ip ?? null,
      metadata: (metadata ?? null) as never,
    });
  }
}
