import type { MetadataRoute } from 'next';
import { getConfig } from '@/lib/server-api';
export const dynamic = 'force-dynamic';
export default async function robots(): Promise<MetadataRoute.Robots> {
  const config = await getConfig();
  const base = config?.tenant.canonicalBase ?? 'http://demo.localtest.me:3000';
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/superadmin', '/account', '/impersonate', '/api'] }], sitemap: base + '/sitemap.xml', host: base };
}
