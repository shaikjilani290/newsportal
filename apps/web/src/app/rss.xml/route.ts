import { serverApi } from '@/lib/server-api';
import type { Paginated, ArticleSummary, TenantPublicConfig } from '@/lib/types';
import { articleHref } from '@/lib/format';

export const dynamic = 'force-dynamic';
function escapeXml(value: string): string { return value.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c] ?? c)); }
export async function GET() {
  const [config, data] = await Promise.all([serverApi<TenantPublicConfig>('/public/config'), serverApi<Paginated<ArticleSummary>>('/public/articles?pageSize=50')]);
  if (!config || !data) return new Response('Not found', { status: 404 });
  const base = config.tenant.canonicalBase;
  const items = data.items.map((a) => '<item><title>' + escapeXml(a.titleTe) + '</title><link>' + base + articleHref(a) + '</link><guid isPermaLink="true">' + base + articleHref(a) + '</guid><pubDate>' + new Date(a.publishedAt).toUTCString() + '</pubDate><description>' + escapeXml(a.summaryTe ?? '') + '</description>' + (a.category ? '<category>' + escapeXml(a.category.nameTe) + '</category>' : '') + '</item>').join('');
  const xml = '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>' + escapeXml(config.tenant.name) + '</title><link>' + base + '</link><description>' + escapeXml(config.tenant.settings.seoDescription ?? config.tenant.name) + '</description><language>te-IN</language><lastBuildDate>' + new Date().toUTCString() + '</lastBuildDate><atom:link href="' + base + '/rss.xml" rel="self" type="application/rss+xml"/>' + items + '</channel></rss>';
  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
