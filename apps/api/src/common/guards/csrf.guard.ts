import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { CryptoService } from '../services/crypto.service';
import { TenantContextService } from '../context/tenant-context';

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly crypto: CryptoService, private readonly context: TenantContextService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const request = ctx.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
    if (request.headers.authorization?.startsWith('Bearer ')) return true;
    const authenticated = Boolean(request.cookies?.['tn_at']);
    if (!authenticated) return true;
    const cookieToken = request.cookies?.['tn_csrf'] as string | undefined;
    const headerToken = request.headers['x-csrf-token'];
    if (!cookieToken || !headerToken || typeof headerToken !== 'string' || !this.crypto.safeEqual(cookieToken, headerToken)) {
      throw new ForbiddenException('CSRF validation failed');
    }
    const tenantId = this.context.get()?.tenantId ?? 'platform';
    const payload = this.crypto.verifyPayload<{ tenantId: string; exp: number }>(cookieToken, 'csrf:' + tenantId);
    if (!payload || payload.exp < Math.floor(Date.now() / 1000)) throw new ForbiddenException('CSRF token expired');
    return true;
  }
}
