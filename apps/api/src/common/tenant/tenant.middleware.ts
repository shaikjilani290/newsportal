import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { TenantContextService } from '../context/tenant-context';
import { TenantResolverService } from './tenant-resolver.service';
import { AppConfigService } from '../../config/app-config.service';

@Injectable()
export class TenantMiddleware implements NestMiddleware {
  constructor(
    private readonly resolver: TenantResolverService,
    private readonly context: TenantContextService,
    private readonly config: AppConfigService,
  ) {}

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    const requestId = String(req.headers['x-request-id'] ?? randomUUID());
    res.setHeader('x-request-id', requestId);

    const internal = req.headers['x-internal-token'];
    const trusted = internal === this.config.value.INTERNAL_API_TOKEN;
    const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
    // Untrusted callers may only steer the tenant outside production (local tooling);
    // internal callers signed with the shared token may address any tenant explicitly.
    const override = String(req.headers['x-tenant-slug'] ?? '')
      ? trusted || this.config.value.NODE_ENV !== 'production'
        ? String(req.headers['x-tenant-slug'])
        : ''
      : '';
    const platformOverride = trusted && String(req.headers['x-platform-context'] ?? '') === '1';
    const resolved =
      platformOverride && !override
        ? { tenant: null, isPlatform: true, host: this.resolver.normalizeHost(host), notFound: false }
        : await this.resolver.resolve(host, override || undefined);

    await this.context.run(
      {
        requestId,
        tenantId: resolved.tenant?.id ?? null,
        tenant: resolved.tenant,
        isPlatform: resolved.isPlatform,
        host: resolved.host,
        userId: null,
        role: null,
      },
      () => {
        if (resolved.tenant) res.setHeader('x-tenant-slug', resolved.tenant.slug);
        if (resolved.notFound) res.setHeader('x-tenant-not-found', '1');
        next();
      },
    );
  }
}