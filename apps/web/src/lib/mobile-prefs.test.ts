import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PREFS, feedQuery, normalizePrefs, optimizedImageFrom, prefsKey, readPrefs, readBookmarks,
  resolveTheme, summaryFor, titleFor, toggleBookmark, writePrefs, type StoredBookmark,
} from './mobile-prefs';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => { data.delete(key); },
    setItem: (key, value) => { data.set(key, String(value)); },
  } as Storage;
}

describe('mobile preferences', () => {
  it('normalizes untrusted input back to safe defaults', () => {
    expect(normalizePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(normalizePrefs({ language: 'fr', theme: 'neon', viewMode: 'grid', categories: 'news' })).toEqual(DEFAULT_PREFS);
    const cleaned = normalizePrefs({ language: 'en', theme: 'dark', viewMode: 'list', state: 'Telangana', district: 'Hyderabad', area: ' Charminar ', categories: ['politics', 'politics', 7, ''], breakingAlerts: 1 });
    expect(cleaned.language).toBe('en');
    expect(cleaned.theme).toBe('dark');
    expect(cleaned.viewMode).toBe('list');
    expect(cleaned.area).toBe('Charminar');
    expect(cleaned.categories).toEqual(['politics']);
    expect(cleaned.breakingAlerts).toBe(true);
  });

  it('persists preferences per tenant slug and survives corrupt storage', () => {
    const store = memoryStorage();
    writePrefs('demo', { ...DEFAULT_PREFS, language: 'en', district: 'Warangal' }, store);
    expect(store.getItem(prefsKey('demo'))).toContain('Warangal');
    expect(readPrefs('demo', store).district).toBe('Warangal');
    expect(readPrefs('other', store)).toEqual(DEFAULT_PREFS);
    store.setItem(prefsKey('demo'), '{not json');
    expect(readPrefs('demo', store)).toEqual(DEFAULT_PREFS);
  });

  it('toggles offline bookmarks without duplicates', () => {
    const store = memoryStorage();
    const item: StoredBookmark = { id: 'a1', slug: 'story-a1', titleTe: 'వార్త', publishedAt: '2026-01-01T00:00:00.000Z', savedAt: '2026-01-01T00:00:00.000Z' };
    expect(toggleBookmark('demo', item, store).saved).toBe(true);
    expect(readBookmarks('demo', store)).toHaveLength(1);
    expect(readBookmarks('demo', store)[0].savedAt).not.toBe(item.savedAt);
    expect(toggleBookmark('demo', item, store).saved).toBe(false);
    expect(readBookmarks('demo', store)).toHaveLength(0);
  });

  it('picks localized title and short summary with safe fallbacks', () => {
    const item = { titleTe: 'తెలుగు శీర్షిక', titleEn: 'English headline', summaryTe: '<p>పూర్తి సారాంశం</p>', summaryEn: 'Full English summary', shortSummaryTe: 'చిన్న సారాంశం' };
    expect(titleFor(item, 'te')).toBe('తెలుగు శీర్షిక');
    expect(titleFor(item, 'en')).toBe('English headline');
    expect(titleFor({ titleTe: 'తెలుగు', titleEn: null }, 'en')).toBe('తెలుగు');
    expect(summaryFor(item, 'te')).toBe('చిన్న సారాంశం');
    expect(summaryFor(item, 'en')).toBe('Full English summary');
    expect(summaryFor({ summaryTe: 'సారాంశం' }, 'te')).toBe('సారాంశం');
    expect(summaryFor({}, 'en')).toBe('');
  });

  it('builds feed query strings with bounded paging and filters', () => {
    expect(feedQuery({ mode: 'for-you', page: 2, pageSize: 50, categories: ['politics', 'sports', ''], district: 'Hyderabad', state: 'Telangana' }))
      .toBe('mode=for-you&page=2&pageSize=20&categories=politics%2Csports&district=Hyderabad');
    expect(feedQuery({ mode: 'latest', page: 1, pageSize: 8, state: 'Telangana' })).toBe('mode=latest&page=1&pageSize=8&state=Telangana');
    expect(feedQuery({ mode: 'breaking', page: 0, pageSize: 0 })).toBe('mode=breaking&page=1&pageSize=1');
  });

  it('prefers the mobile cover and builds responsive srcsets', () => {
    expect(optimizedImageFrom({})).toBeNull();
    const optimized = optimizedImageFrom({
      image: { url: '/api/media/main.webp', variants: { '320': '/api/media/main-320.webp', '1024': '/api/media/main-1024.webp' } },
      mobileImage: { url: '/api/media/mobile.webp', variants: { w640: '/api/media/mobile-640.webp', w320: '/api/media/mobile-320.webp' } },
    });
    expect(optimized).toEqual({
      src: '/api/media/mobile.webp',
      srcSet: '/api/media/mobile-320.webp 320w, /api/media/mobile-640.webp 640w',
    });
    expect(optimizedImageFrom({ imageUrl: '/api/media/fallback.webp' })).toEqual({ src: '/api/media/fallback.webp' });
  });

  it('resolves system theme against the OS preference', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });
});
