import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasPermission, type Permission, type UserRole } from '@news/shared';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { PLATFORM_ONLY_KEY } from '../decorators/platform.decorator';
import { TenantContextService } from '../context/tenant-context';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly context: TenantContextService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const platformOnly = this.reflector.getAllAndOverride<boolean>(PLATFORM_ONLY_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (platformOnly && !this.context.getOrThrow().isPlatform) throw new ForbiddenException('Platform access only');
    const required = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!required || required.length === 0) return true;
    const { role } = this.context.currentUser();
    if (!role) throw new ForbiddenException('No role assigned');
    const allowed = required.every((permission) => hasPermission(role as UserRole, permission));
    if (!allowed) throw new ForbiddenException('Your role cannot perform this action');
    return true;
  }
}
