import 'server-only';
import { headers } from 'next/headers';
import { cache } from 'react';
import type { TenantPublicConfig } from './types';

const INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';
const INTERNAL_TOKEN = process.env.INTERNAL_API_TOKEN ?? '';

export function requestHost(): string {
  const h = headers();
  return (h.get('x-forwarded-host') ?? h.get('host') ?? '').split(',')[0].trim();
}

export function hostSlug(): string {
  return (headers().get('x-tenant-slug') ?? '').trim();
}

export const tenantContext = cache(async (): Promise<{ isPlatform: boolean; slug: string; host: string; found: boolean }> => {
  const host = requestHost();
  const platformHost = process.env.PLATFORM_HOST ?? 'platform.localtest.me';
  const platformDomain = process.env.PLATFORM_DOMAIN ?? 'localtest.me';
  const clean = host.split(':')[0].toLowerCase();
  if (clean === 'localhost' || clean === '127.0.0.1') {
    // Opt-in local testing: loopback is a secure context, so Playwright uses
    // it for service-worker/install flows when a default tenant is configured.
    const devSlug = (process.env.DEV_DEFAULT_TENANT ?? '').trim().toLowerCase();
    if (/^[a-z0-9-]+$/.test(devSlug)) return { isPlatform: false, slug: devSlug, host: clean, found: true };
  }
  if (!clean || clean === platformHost || clean === platformDomain || clean === 'localhost' || clean === '127.0.0.1') {
    return { isPlatform: true, slug: '', host: clean, found: true };
  }
  try {
    const res = await fetch(INTERNAL_URL + '/api/public/tenant/resolve?host=' + encodeURIComponent(clean), {
      cache: 'no-store',
      // Server-to-server call: carry the shared internal token so it is
      // recognised as trusted infrastructure and does not draw from the
      // external per-client rate-limit bucket (which would otherwise 429
      // under normal traffic and break tenant resolution for every page).
      headers: { 'x-internal-token': process.env.INTERNAL_API_TOKEN ?? '' },
    });
    if (!res.ok) return { isPlatform: false, slug: '', host: clean, found: false };
    const data = (await res.json()) as { found: boolean; isPlatform: boolean; slug: string | null };
    return { isPlatform: data.isPlatform, slug: data.slug ?? '', host: clean, found: data.found };
  } catch {
    const devHost = clean.endsWith('.localhost') && process.env.NODE_ENV !== 'production';
    const slug = clean.endsWith('.' + platformDomain)
      ? clean.slice(0, -(platformDomain.length + 1))
      : (devHost ? clean.slice(0, -'.localhost'.length) : '');
    return { isPlatform: false, slug, host: clean, found: false };
  }
});

export async function serverApi<T>(path: string, slug?: string): Promise<T | null> {
  const tenant = await tenantContext();
  const targetSlug = slug ?? tenant.slug;
  try {
    const res = await fetch(INTERNAL_URL + '/api' + path, {
      cache: 'no-store',
      headers: {
        'x-internal-token': INTERNAL_TOKEN,
        ...(tenant.isPlatform ? { 'x-platform-context': '1' } : {}),
        ...(targetSlug ? { 'x-tenant-slug': targetSlug } : {}),
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch { return null; }
}

export const getConfig = cache(async (): Promise<TenantPublicConfig | null> => {
  const tenant = await tenantContext();
  if (!tenant.slug) return null;
  return serverApi<TenantPublicConfig>('/public/config');
});