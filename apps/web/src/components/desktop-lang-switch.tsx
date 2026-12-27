'use client';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';

export function DesktopLangSwitch() {
  const { prefs, updatePrefs } = useMobilePrefs();
  const te = prefs.language === 'te';
  return (
    <div className="mr-1 hidden items-center gap-1 md:flex" role="group" aria-label="Language">
      <button type="button" className={'ed-lang-btn' + (te ? ' is-active' : '')} onClick={() => updatePrefs({ language: 'te' })} aria-pressed={te}>తెలుగు</button>
      <span className="text-xs text-muted" aria-hidden>/</span>
      <button type="button" className={'ed-lang-btn' + (!te ? ' is-active' : '')} onClick={() => updatePrefs({ language: 'en' })} aria-pressed={!te}>English</button>
    </div>
  );
}