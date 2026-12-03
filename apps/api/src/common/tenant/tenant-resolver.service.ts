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

  async resolve(rawHost: string | undefined, overrideSlug?: string): Promise<ResolvedTenant> {
const host = this.normalizeHost(rawHost);
// An internal caller may address a tenant (or the platform) by override; the host is then informational.
const effectiveSlug = overrideSlug ?? '';
    const key = (effectiveSlug ? 'slug:' + effectiveSlug : host) || 'empty';
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    let result: ResolvedTenant = { tenant: null, isPlatform: false, host, notFound: true };
    if (this.isPlatformHost(host) && !effectiveSlug) {
      result = { tenant: null, isPlatform: true, host, notFound: false };
    } else {
      let tenant: Tenant | null = null;
      if (effectiveSlug) {
      tenant = await this.tenants.findOne({ where: { slug: effectiveSlug } });
    } else {
        const suffix = '.' + this.config.value.PLATFORM_DOMAIN.toLowerCase();
        if (host.endsWith(suffix)) {
          const slug = host.slice(0, -suffix.length);
          if (slug && !slug.includes('.')) tenant = await this.tenants.findOne({ where: { slug } });
        }
        if (!tenant) {
          const domain = await this.domains.findOne({ where: { domain: host } });
          if (domain && ['verified', 'ssl_active'].includes(domain.status)) {
            tenant = await this.tenants.findOne({ where: { id: domain.tenantId } });
          }
        }
      }
      if (tenant && !tenant.deletedAt && !['suspended', 'deleted'].includes(tenant.status)) {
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