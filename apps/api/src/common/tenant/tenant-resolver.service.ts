import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant, TenantDomain } from '../../database/entities';
import { AppConfigService } from '../../config/app-config.service';

export interface ResolvedTenant {
  tenant: Tenant | null;
  isPlatform: boolean;
  host: string;
  notFound: boolean;
}

interface CacheEntry {
  value: ResolvedTenant;
  expiresAt: number;
}

@Injectable()
export class TenantResolverService {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly ttlMs = 60_000;

  constructor(
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(TenantDomain) private readonly domains: Repository<TenantDomain>,
    private readonly config: AppConfigService,
  ) {}

  normalizeHost(rawHost: string | undefined): string {
    const host = (rawHost ?? '').split(',')[0].trim().toLowerCase();
    if (!host) return '';
    const withoutPort = host.replace(/:\d+$/, '').replace(/\.$/, '');
    return withoutPort.startsWith('www.') ? withoutPort.slice(4) : withoutPort;
  }

  isPlatformHost(host: string): boolean {
    const platform = this.config.value.PLATFORM_HOST.toLowerCase();
    const domain = this.config.value.PLATFORM_DOMAIN.toLowerCase();
    return host === platform || host === domain || host === 'localhost' || host === '127.0.0.1';
  }

  /**
   * Opt-in local testing switch: when DEV_DEFAULT_TENANT is set, loopback
   * hosts (which browsers treat as a secure context) resolve to that tenant,
   * so service-worker and install flows can be exercised locally. Unset in
   * production, where loopback stays the platform host.
   */
  private devDefaultSlug(host: string): string {
    if (host !== 'localhost' && host !== '127.0.0.1') return '';
    const slug = (process.env.DEV_DEFAULT_TENANT ?? '').trim().toLowerCase();
    return /^[a-z0-9-]+$/.test(slug) ? slug : '';
  }

  async resolve(rawHost: string | undefined, overrideSlug?: string): Promise<ResolvedTenant> {
const host = this.normalizeHost(rawHost);
// An internal caller may address a tenant (or the platform) by override; the host is then informational.
const effectiveSlug = overrideSlug ?? '';
const devSlug = effectiveSlug ? '' : this.devDefaultSlug(host);
    const key = (effectiveSlug ? 'slug:' + effectiveSlug : devSlug ? 'dev:' + devSlug : host) || 'empty';
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    let result: ResolvedTenant = { tenant: null, isPlatform: false, host, notFound: true };
    if (this.isPlatformHost(host) && !effectiveSlug && !devSlug) {
      result = { tenant: null, isPlatform: true, host, notFound: false };
    } else {
      let tenant: Tenant | null = null;
      if (effectiveSlug || devSlug) {
      tenant = await this.tenants.findOne({ where: { slug: effectiveSlug || devSlug } });
    } else {
        const suffix = '.' + this.config.value.PLATFORM_DOMAIN.toLowerCase();
        if (host.endsWith(suffix)) {
          const slug = host.slice(0, -suffix.length);
          if (slug && !slug.includes('.')) tenant = await this.tenants.findOne({ where: { slug } });
          // A platform subdomain still obeys its domain record: pending,
          // suspended, failed or expired domains must not serve.
          if (tenant) {
            const platformDomain = await this.domains.findOne({ where: { domain: host, tenantId: tenant.id } });
            const usable = !platformDomain
              || (['verified', 'provisioning', 'ssl_active'].includes(platformDomain.status)
                && (!platformDomain.expiresAt || platformDomain.expiresAt.getTime() > Date.now()));
            if (!usable) tenant = null;
          }
        }
        // Development only: <slug>.localhost is treated as a secure context by
        // modern browsers, so PWA/service-worker flows can be exercised locally.
        if (!tenant && this.config.value.NODE_ENV !== 'production' && host.endsWith('.localhost')) {
          const slug = host.slice(0, -'.localhost'.length);
          if (slug && !slug.includes('.')) tenant = await this.tenants.findOne({ where: { slug } });
        }
        if (!tenant) {
          const domain = await this.domains.findOne({ where: { domain: host } });
          const domainUsable = domain
            && ['verified', 'provisioning', 'ssl_active'].includes(domain.status)
            && (!domain.expiresAt || domain.expiresAt.getTime() > Date.now());
          if (domainUsable) {
            tenant = await this.tenants.findOne({ where: { id: domain.tenantId } });
          }
        }
      }
      // Only serving statuses resolve publicly. Onboarding drafts, suspended
      // and expired tenants stay private without deleting any data.
      if (tenant && !tenant.deletedAt && ['active', 'trial', 'past_due'].includes(tenant.status)) {
        result = { tenant, isPlatform: false, host, notFound: false };
      }
    }
    this.cache.set(key, { value: result, expiresAt: Date.now() + this.ttlMs });
    return result;
  }

  invalidate(): void {
    this.cache.clear();
  }
}