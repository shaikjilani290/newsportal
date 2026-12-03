import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { TenantContextService } from '../context/tenant-context';
import { AppConfigService } from '../../config/app-config.service';

interface TokenPayload {
  sub: string;
  tenantId: string | null;
  role: string;
  email: string;
  name: string;
  scope: 'access' | 'refresh';
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly context: TenantContextService,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const request = ctx.switchToHttp().getRequest<Request & { user?: unknown }>();
    const bearer = request.headers.authorization?.startsWith('Bearer ')
      ? request.headers.authorization.slice(7)
      : null;
    const token = bearer ?? (request.cookies?.['tn_at'] as string | undefined);
    if (!token) throw new UnauthorizedException('Authentication required');

    try {
      const payload = await this.jwt.verifyAsync<TokenPayload>(token, { secret: this.config.value.JWT_ACCESS_SECRET });
      if (payload.scope !== 'access') throw new UnauthorizedException('Invalid access token');
      const tenantContext = this.context.getOrThrow();
      if (payload.tenantId && payload.tenantId !== tenantContext.tenantId) {
        throw new UnauthorizedException('Token does not belong to this publication');
      }
      if (!payload.tenantId && !tenantContext.isPlatform) {
        throw new UnauthorizedException('Platform token used on a tenant domain');
      }
      this.context.setUser(payload.sub, payload.role);
      request.user = {
        id: payload.sub,
        tenantId: payload.tenantId,
        name: payload.name,
        email: payload.email,
        role: payload.role,
        permissions: [],
      };
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid or expired session');
    }
  }
}
