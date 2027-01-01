'use client';
import { Globe2 } from 'lucide-react';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';

export function DesktopLangSwitch() {
  const { prefs, updatePrefs } = useMobilePrefs();
  const te = prefs.language === 'te';
  return (
    <div className="mr-1 hidden items-center gap-1 md:flex" role="group" aria-label="Language">
      <Globe2 size={14} aria-hidden className="text-ink" />
      <button type="button" className={'ed-lang-btn' + (te ? ' is-active' : '')} onClick={() => updatePrefs({ language: 'te' })} aria-pressed={te}>తెలుగు</button>
      <span className="text-[11px] text-muted" aria-hidden>/</span>
      <button type="button" className={'ed-lang-btn' + (!te ? ' is-active' : '')} onClick={() => updatePrefs({ language: 'en' })} aria-pressed={!te}>English</button>
    </div>
  );
}