import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '../../config/app-config.service';
import { TenantContextService } from '../context/tenant-context';
import { isValidInternalToken } from '../utils/internal-token';

interface Bucket { count: number; resetAt: number }

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly config: AppConfigService, private readonly context: TenantContextService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const request = ctx.switchToHttp().getRequest<Request>();
    const route = request.path;
    const isAuth = /\/(auth\/login|auth\/otp|auth\/reader)/.test(route) || route.includes('/tips') || route.includes('/comments');
    // Trusted server-to-server calls (Next.js -> API, verified by the shared
    // internal token) are the application's own infrastructure and must not
    // consume the per-client rate-limit budget: behind one proxy every page
    // load would otherwise draw from a single shared bucket and legitimate
    // traffic would start receiving 429s under normal concurrency. Sensitive
    // endpoints (login, OTP, registration, tips, comments) are never exempt,
    // so an internal caller cannot be used to brute-force them either.
    const internal = isValidInternalToken(request.headers['x-internal-token'], this.config.value.INTERNAL_API_TOKEN);
    if (internal && !isAuth) return true;
    const max = isAuth ? 12 : this.config.value.RATE_LIMIT_MAX;
    const windowMs = (isAuth ? 60 : this.config.value.RATE_LIMIT_WINDOW_SECONDS) * 1000;
    const tenant = this.context.get()?.tenantId ?? 'platform';
    const ip = String(request.ip ?? request.socket.remoteAddress ?? 'unknown');
    const key = tenant + ':' + ip + ':' + (isAuth ? 'sensitive' : 'general');
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    bucket.count += 1;
    if (bucket.count > max) throw new HttpException('Too many requests. Please slow down.', HttpStatus.TOO_MANY_REQUESTS);
    if (this.buckets.size > 10000) {
      for (const [bucketKey, value] of this.buckets) if (value.resetAt <= now) this.buckets.delete(bucketKey);
    }
    return true;
  }
}
