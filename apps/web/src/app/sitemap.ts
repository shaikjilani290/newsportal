import type { MetadataRoute } from 'next';
import { getConfig, serverApi } from '@/lib/server-api';
import type { Paginated, ArticleSummary } from '@/lib/types';
import { articleHref } from '@/lib/format';
export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const config = await getConfig();
  if (!config) return [];
  const base = config.tenant.canonicalBase;
  const data = await serverApi<Paginated<ArticleSummary>>('/public/articles?pageSize=100');
  const fixed = ['', '/epaper', '/spot-news', '/search', '/pages/about', '/pages/contact', '/pages/privacy', '/pages/terms'].map((path) => ({ url: base + path, lastModified: new Date(), changeFrequency: 'daily' as const, priority: path === '' ? 1 : 0.6 }));
  const categories = config.categories.map((c) => ({ url: base + '/category/' + c.slug, lastModified: new Date(), changeFrequency: 'hourly' as const, priority: 0.7 }));
  const articles = (data?.items ?? []).map((a) => ({ url: base + articleHref(a), lastModified: new Date(a.updatedAt), changeFrequency: 'daily' as const, priority: 0.8 }));
  return [...fixed, ...categories, ...articles];
}
