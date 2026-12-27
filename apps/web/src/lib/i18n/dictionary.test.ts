import { describe, expect, it } from 'vitest';
import { DICTIONARIES, en, te, formatMoney, getDictionary, normalizeLanguage, translate } from './index';

describe('dashboard i18n dictionary', () => {
  it('keeps every language in sync with the English dictionary', () => {
    const enKeys = Object.keys(en).sort();
    for (const [language, dictionary] of Object.entries(DICTIONARIES)) {
      expect(Object.keys(dictionary).sort(), 'keys for ' + language).toEqual(enKeys);
      for (const [key, value] of Object.entries(dictionary)) {
        expect(value.trim().length, language + '.' + key).toBeGreaterThan(0);
      }
    }
  });

  it('actually translates the interface keys to Telugu', () => {
    const keys = ['nav.dashboard', 'nav.articles', 'dashboard.title', 'articles.new', 'settings.title', 'shell.language'] as const;
    for (const key of keys) {
      expect(te[key]).not.toBe(en[key]);
    }
    expect(te['dashboard.title']).toBe('డాష్‌బోర్డ్');
    expect(te['shell.language.te']).toBe('తెలుగు');
  });

  it('defaults to English and normalizes unknown languages safely', () => {
    expect(normalizeLanguage(undefined)).toBe('en');
    expect(normalizeLanguage('te')).toBe('te');
    expect(normalizeLanguage('xx')).toBe('en');
    expect(getDictionary('te')['nav.dashboard']).toBe('డాష్‌బోర్డ్');
    expect(getDictionary(undefined)['nav.dashboard']).toBe('Dashboard');
  });

  it('interpolates placeholders and formats Indian money independent of language', () => {
    expect(translate(en, 'articles.total', { count: 12 })).toBe('Total 12 articles');
    expect(translate(te, 'articles.total', { count: 12 })).toBe('మొత్తం 12 వార్తలు');
    expect(formatMoney(50000, 'en')).toBe('₹500');
    expect(formatMoney(600000, 'te')).toContain('₹');
  });
});
