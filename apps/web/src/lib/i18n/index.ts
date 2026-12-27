import { DASHBOARD_LANGUAGES, DEFAULT_DASHBOARD_LANGUAGE, type DashboardLanguage } from '@news/shared';
import { en, type Dictionary, type TranslationKey } from './en';
import { te } from './te';

export type { Dictionary, TranslationKey };
export const DEFAULT_LANGUAGE: DashboardLanguage = DEFAULT_DASHBOARD_LANGUAGE;

/**
 * Central dictionary registry. To add a language: add its code in
 * packages/shared constants and add a dictionary record of type Dictionary.
 */
export const DICTIONARIES: Record<DashboardLanguage, Dictionary> = { en, te };

export const LANGUAGE_OPTIONS = DASHBOARD_LANGUAGES.map((language) => ({
  code: language.code,
  label: language.label,
  nativeLabel: language.nativeLabel,
}));

export function normalizeLanguage(value: unknown): DashboardLanguage {
  return value === 'te' ? 'te' : 'en';
}

export function getDictionary(language: unknown): Dictionary {
  return DICTIONARIES[normalizeLanguage(language)] ?? DICTIONARIES[DEFAULT_LANGUAGE];
}

/** Interpolates {name} placeholders and falls back to English, then the key. */
export function translate(dictionary: Dictionary, key: TranslationKey, vars?: Record<string, string | number>): string {
  let value: string = dictionary[key] ?? en[key] ?? key;
  if (vars) {
    for (const [name, replacement] of Object.entries(vars)) {
      value = value.split('{' + name + '}').join(String(replacement));
    }
  }
  return value;
}

export function localeCode(language: unknown): string {
  return normalizeLanguage(language) === 'te' ? 'te-IN' : 'en-IN';
}

export function formatNumber(value: number | string, language: unknown): string {
  return Number(value ?? 0).toLocaleString(localeCode(language));
}

export function formatDate(value: string | Date | null | undefined, language: unknown, options?: Intl.DateTimeFormatOptions): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(localeCode(language), options ?? { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(value: string | Date | null | undefined, language: unknown): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(localeCode(language));
}

/** Formats a paise amount as rupees in the active language. */
export function formatMoney(paise: number, language: unknown = 'en'): string {
  return '₹' + Math.round(Number(paise ?? 0) / 100).toLocaleString(localeCode(language));
}

export { en, te };
