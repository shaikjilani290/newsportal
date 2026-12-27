'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/lib/client-api';
import {
  DEFAULT_LANGUAGE, en, formatDate, formatDateTime, formatMoney, formatNumber, getDictionary,
  normalizeLanguage, translate, type TranslationKey,
} from '@/lib/i18n';

type Language = 'en' | 'te';

interface I18nValue {
  language: Language;
  setLanguage: (next: Language) => Promise<void>;
  saving: boolean;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  n: (value: number | string) => string;
  d: (value: string | Date | null | undefined, options?: Intl.DateTimeFormatOptions) => string;
  dt: (value: string | Date | null | undefined) => string;
  money: (paise: number) => string;
}

const fallback: I18nValue = {
  language: 'en',
  setLanguage: async () => undefined,
  saving: false,
  t: (key, vars) => translate(en, key, vars),
  n: (value) => formatNumber(value, 'en'),
  d: (value, options) => formatDate(value, 'en', options),
  dt: (value) => formatDateTime(value, 'en'),
  money: (paise) => formatMoney(paise, 'en'),
};

const I18nContext = createContext<I18nValue>(fallback);

export function DashboardI18nProvider({
  initialLanguage, locked = false, children,
}: { initialLanguage?: string; locked?: boolean; children: ReactNode }) {
  const initial = normalizeLanguage(initialLanguage);
  const [language, setLanguageState] = useState<Language>(initial);
  const [saving, setSaving] = useState(false);

  // A tenant switch or server-side preference update resets the provider.
  useEffect(() => { setLanguageState(initial); }, [initial]);

  const setLanguage = useCallback(async (next: Language) => {
    if (locked) return;
    const normalized = normalizeLanguage(next);
    setLanguageState(normalized);
    setSaving(true);
    try {
      // Persist in the user's preferences on the API. The server returns the
      // same language after logout and a later login.
      await api('/auth/preferences', { method: 'PATCH', body: JSON.stringify({ dashboardLanguage: normalized }) });
    } catch {
      // Keep the selected language for this session even if the network fails;
      // the next switch retries persistence.
    } finally {
      setSaving(false);
    }
  }, [locked]);

  const value = useMemo<I18nValue>(() => {
    const dictionary = getDictionary(language);
    return {
      language,
      setLanguage,
      saving,
      t: (key, vars) => translate(dictionary, key, vars),
      n: (v) => formatNumber(v, language),
      d: (v, options) => formatDate(v, language, options),
      dt: (v) => formatDateTime(v, language),
      money: (paise) => formatMoney(paise, language),
    };
  }, [language, saving, setLanguage]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}

/** English fallback for shared UI rendered outside the tenant dashboard (Super Admin). */
export function useOptionalI18n(): I18nValue {
  return useContext(I18nContext);
}

export { DEFAULT_LANGUAGE };
