import { mobilePrefsSchema } from '@news/shared';

export interface MobilePrefs {
  language: 'te' | 'en';
  theme: 'light' | 'dark' | 'system';
  viewMode: 'short' | 'list';
  state: string; district: string; area: string; categories: string[];
  breakingAlerts: boolean; dailyDigest: boolean; epaperAlerts: boolean;
}
export type MobileTheme = MobilePrefs['theme'];
export type MobileFeedMode = 'for-you' | 'latest' | 'trending' | 'breaking';

export const DEFAULT_PREFS: MobilePrefs = {
  language: 'te', theme: 'light', viewMode: 'short',
  state: '', district: '', area: '', categories: [],
  breakingAlerts: false, dailyDigest: false, epaperAlerts: false,
};

const PREFIX = 'tn:';

function safeStorage(storage?: Storage | null): Storage | null {
  if (storage) return storage;
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

export function prefsKey(slug: string): string { return PREFIX + slug + ':prefs'; }
export function bookmarksKey(slug: string): string { return PREFIX + slug + ':bookmarks'; }
export const ACTIVE_SLUG_KEY = PREFIX + 'active-slug';
export const INSTALL_DISMISS_KEY = PREFIX + 'install-dismissed';

export function normalizePrefs(input: unknown): MobilePrefs {
  const base = { ...DEFAULT_PREFS };
  if (!input || typeof input !== 'object') return base;
  const record = input as Record<string, unknown>;
  const parsed = mobilePrefsSchema.safeParse({
    ...base,
    language: record.language === 'en' ? 'en' : 'te',
    theme: record.theme === 'dark' || record.theme === 'system' ? record.theme : 'light',
    viewMode: record.viewMode === 'list' ? 'list' : 'short',
    state: typeof record.state === 'string' ? record.state.slice(0, 60) : '',
    district: typeof record.district === 'string' ? record.district.slice(0, 80) : '',
    area: typeof record.area === 'string' ? record.area.slice(0, 80) : '',
    categories: Array.isArray(record.categories)
      ? [...new Set(record.categories.filter((c): c is string => typeof c === 'string').map((c) => c.slice(0, 80)).filter(Boolean))].slice(0, 30)
      : [],
    breakingAlerts: Boolean(record.breakingAlerts),
    dailyDigest: Boolean(record.dailyDigest),
    epaperAlerts: Boolean(record.epaperAlerts),
  });
  return parsed.success ? parsed.data : base;
}

export function readPrefs(slug: string, storage?: Storage | null): MobilePrefs {
  const store = safeStorage(storage);
  if (!store || !slug) return { ...DEFAULT_PREFS };
  try {
    const raw = store.getItem(prefsKey(slug));
    return raw ? normalizePrefs(JSON.parse(raw)) : { ...DEFAULT_PREFS };
  } catch { return { ...DEFAULT_PREFS }; }
}

export function writePrefs(slug: string, prefs: MobilePrefs, storage?: Storage | null): void {
  const store = safeStorage(storage);
  if (!store || !slug) return;
  try { store.setItem(prefsKey(slug), JSON.stringify(normalizePrefs(prefs))); } catch { /* storage may be full or blocked */ }
}

export interface StoredBookmark {
  id: string; titleTe: string; titleEn?: string | null; slug: string;
  categorySlug?: string | null; publishedAt: string; savedAt: string; imageUrl?: string | null;
}

export function readBookmarks(slug: string, storage?: Storage | null): StoredBookmark[] {
  const store = safeStorage(storage);
  if (!store || !slug) return [];
  try {
    const parsed = JSON.parse(store.getItem(bookmarksKey(slug)) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row): row is StoredBookmark => Boolean(row && typeof row.id === 'string' && typeof row.slug === 'string')).slice(0, 300);
  } catch { return []; }
}

export function writeBookmarks(slug: string, rows: StoredBookmark[], storage?: Storage | null): void {
  const store = safeStorage(storage);
  if (!store || !slug) return;
  try { store.setItem(bookmarksKey(slug), JSON.stringify(rows.slice(0, 300))); } catch { /* ignore */ }
}

export function toggleBookmark(slug: string, item: StoredBookmark, storage?: Storage | null): { saved: boolean; rows: StoredBookmark[] } {
  const rows = readBookmarks(slug, storage);
  const exists = rows.some((row) => row.id === item.id);
  const next = exists ? rows.filter((row) => row.id !== item.id) : [{ ...item, savedAt: new Date().toISOString() }, ...rows].slice(0, 300);
  writeBookmarks(slug, next, storage);
  return { saved: !exists, rows: next };
}

export function titleFor(item: { titleTe: string; titleEn?: string | null }, language: MobilePrefs['language']): string {
  return language === 'en' && item.titleEn?.trim() ? item.titleEn : item.titleTe;
}

export function summaryFor(item: { summaryTe?: string | null; summaryEn?: string | null; shortSummaryTe?: string | null }, language: MobilePrefs['language']): string {
  const short = item.shortSummaryTe?.trim();
  const primary = language === 'en'
    ? (item.summaryEn?.trim() || item.summaryTe?.trim() || short || '')
    : (short || item.summaryTe?.trim() || '');
  return primary.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function feedQuery(options: {
  mode: MobileFeedMode; page: number; pageSize: number;
  categories?: string[]; district?: string; state?: string; q?: string;
}): string {
  const params = new URLSearchParams();
  params.set('mode', options.mode);
  params.set('page', String(Math.max(1, options.page)));
  params.set('pageSize', String(Math.min(20, Math.max(1, options.pageSize))));
  const categories = (options.categories ?? []).map((c) => c.trim()).filter(Boolean).slice(0, 20);
  if (categories.length) params.set('categories', categories.join(','));
  if (options.district?.trim()) params.set('district', options.district.trim());
  else if (options.state?.trim()) params.set('state', options.state.trim());
  if (options.q?.trim()) params.set('q', options.q.trim().slice(0, 80));
  return params.toString();
}

export function optimizedImageFrom(item: {
  mobileImage?: { url: string; variants?: Record<string, string> } | null;
  mobileImageUrl?: string | null;
  image?: { url: string; variants?: Record<string, string> } | null;
  imageUrl?: string | null;
}): { src: string; srcSet?: string } | null {
  const preferred = item.mobileImage ?? item.image ?? null;
  const src = preferred?.url ?? item.mobileImageUrl ?? item.imageUrl ?? null;
  if (!src) return null;
  const variants = preferred?.variants ?? {};
  const entries = Object.entries(variants)
    .map(([key, url]) => {
      const width = Number(String(key).replace(/[^0-9]/g, ''));
      return width > 0 && url ? { width, url } : null;
    })
    .filter((entry): entry is { width: number; url: string } => Boolean(entry))
    .sort((a, b) => a.width - b.width);
  if (!entries.length) return { src };
  return { src, srcSet: entries.map((entry) => entry.url + ' ' + entry.width + 'w').join(', ') };
}

export function resolveTheme(theme: MobileTheme, prefersDark: boolean): 'light' | 'dark' {
  if (theme === 'system') return prefersDark ? 'dark' : 'light';
  return theme;
}

export function readingMinutesLabel(minutes: number, language: MobilePrefs['language']): string {
  const value = Math.max(1, Math.round(minutes || 1));
  return language === 'en' ? value + ' min read' : value + ' నిమి పఠనం';
}
