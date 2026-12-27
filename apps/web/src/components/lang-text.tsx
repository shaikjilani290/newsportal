'use client';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';
import { timeAgo } from '@/lib/format';

/** Current site language from the masthead తెలుగు / English toggle. */
export function useLang(): 'te' | 'en' {
  return useMobilePrefs().prefs.language;
}

/** Renders the Telugu or English variant of a text pair, following the
 *  site language toggle (falls back to Telugu when no English exists). */
export function LangText({ te, en }: { te: string; en?: string | null }) {
  const lang = useLang();
  return <>{lang === 'en' && en?.trim() ? en : te}</>;
}

/** Relative publish time in the active site language. */
export function TimeAgo({ value }: { value: string | Date }) {
  const lang = useLang();
  return <>{timeAgo(value, lang)}</>;
}
