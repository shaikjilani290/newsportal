import { formatDistanceToNowStrict, format } from 'date-fns';
import { te, enUS } from 'date-fns/locale';

export function timeAgo(value: string | Date, lang: 'te' | 'en' = 'te'): string {
  try { return formatDistanceToNowStrict(new Date(value), { addSuffix: true, locale: lang === 'en' ? enUS : te }); } catch { return ''; }
}
export function dateLabel(value: string | Date): string {
  try { return format(new Date(value), 'd MMM yyyy, h:mm a', { locale: te }); } catch { return ''; }
}
export function compactNumber(value: number): string {
  if (value >= 1000000) return (value / 1000000).toFixed(1) + 'M';
  if (value >= 1000) return (value / 1000).toFixed(1) + 'K';
  return String(value);
}
export function articleHref(article: { category?: { slug: string } | null; slug: string; id: string }): string {
  return '/telugu-news/' + (article.category?.slug ?? 'news') + '/' + article.slug + '-' + article.id;
}
export function stripHtml(html: string): string { return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
export function initials(name: string): string { return name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase(); }
