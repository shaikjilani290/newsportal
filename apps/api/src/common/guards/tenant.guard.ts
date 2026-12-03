import { CanActivate, ExecutionContext, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { Reflector } from '@nestjs/core';
import { TenantContextService } from '../context/tenant-context';
import { TENANT_OPTIONAL_KEY } from '../decorators/platform.decorator';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly context: TenantContextService) {}

  canActivate(context: ExecutionContext): boolean {
    const optional = this.reflector.getAllAndOverride<boolean>(TENANT_OPTIONAL_KEY, [context.getHandler(), context.getClass()]);
    const ctx = this.context.getOrThrow();
    if (!ctx.tenantId && !ctx.isPlatform && !optional) {
      throw new NotFoundException('Unknown publication');
    }
  // Tenant consoles must never run against the platform host. Their repositories
  // rely on a tenant id, and a platform token must not read across publications.
  const request = context.switchToHttp().getRequest<Request>();
  const path = request.path.startsWith('/api/') ? request.path.slice(4) : request.path;
  if (ctx.isPlatform && !optional && (path.startsWith('/admin') || path.startsWith('/reader'))) {
    throw new ForbiddenException('Use a publication domain for this operation');
  }
    return true;
  }
}