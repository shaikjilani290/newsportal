import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import type { Tenant } from '../../database/entities';

export interface RequestContext {
  requestId: string;
  tenantId: string | null;
  tenant: Tenant | null;
  isPlatform: boolean;
  host: string;
  userId?: string | null;
  role?: string | null;
}

@Injectable()
export class TenantContextService {
  private readonly storage = new AsyncLocalStorage<RequestContext>();

  run<T>(context: RequestContext, callback: () => T): T {
    return this.storage.run(context, callback);
  }

  get(): RequestContext | undefined {
    return this.storage.getStore();
  }

  getOrThrow(): RequestContext {
    const context = this.storage.getStore();
    if (!context) throw new InternalServerErrorException('Tenant context is not available');
    return context;
  }

  getTenantId(): string {
    const context = this.getOrThrow();
    if (!context.tenantId) throw new InternalServerErrorException('Tenant context is required');
    return context.tenantId;
  }

  getTenant(): Tenant {
    const context = this.getOrThrow();
    if (!context.tenant) throw new InternalServerErrorException('Tenant context is required');
    return context.tenant;
  }

  isPlatform(): boolean {
    return this.getOrThrow().isPlatform;
  }

  currentUser(): { id: string | null; role: string | null } {
    const context = this.getOrThrow();
    return { id: context.userId ?? null, role: context.role ?? null };
  }

  setUser(userId: string, role: string): void {
    const context = this.getOrThrow();
    context.userId = userId;
    context.role = role;
  }
}
