'use client';
import Link from 'next/link';
import { Bookmark, Home, MapPin, RefreshCw, WifiOff } from 'lucide-react';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';
import { usePwa } from '@/components/pwa-register';
import { readBookmarks } from '@/lib/mobile-prefs';
import { timeAgo } from '@/lib/format';

export function OfflinePanel() {
  const { prefs, hydrated, slug } = useMobilePrefs();
  const { online } = usePwa();
  const rows = hydrated ? readBookmarks(slug) : [];
  const en = prefs.language === 'en';
  const t = (te: string, english: string) => (en ? english : te);
  return (
    <div className="m-page" data-mobile-offline>
      <div className="m-empty min-h-[30vh]">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-[var(--m-surface-soft)] text-brand"><WifiOff size={28} /></span>
        <h1 className="mt-4 text-2xl font-black">{t('మీరు ఆఫ్‌లైన్‌లో ఉన్నారు', "You're offline")}</h1>
        {hydrated && online === 'online' ? <p className="mt-2 rounded-full bg-[var(--m-surface-soft)] px-3 py-1 text-xs font-bold text-brand">{t('ఇంటర్నెట్ తిరిగి వచ్చింది — హోమ్ తెరవండి', 'Connection is back — open Home')}</p> : null}
        <p className="mt-2 max-w-sm text-sm leading-6 text-muted">
          {t('ఇంటర్నెట్ రాగానే తాజా వార్తలు లోడ్ అవుతాయి. మీరు ఇంతకుముందు చదివినవి, సేవ్ చేసినవి దిగువన ఉన్నాయి.', 'Fresh stories load as soon as you reconnect. Stories you read or saved earlier are below.')}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/" className="m-btn"><Home size={15} /> {t('హోమ్‌కు వెళ్లండి', 'Go to Home')}</Link>
          <Link href="/bookmarks" className="m-btn m-btn-secondary"><Bookmark size={15} /> {t('సేవ్ చేసినవి', 'Saved stories')}</Link>
          <button type="button" className="m-btn m-btn-secondary" onClick={() => window.location.reload()}><RefreshCw size={15} /> {t('మళ్లీ ప్రయత్నించండి', 'Try again')}</button>
        </div>
      </div>

      {rows.length ? (
        <section className="m-section">
          <h2 className="m-section-title"><Bookmark size={16} /> {t('ఈ పరికరంలో సేవ్ చేసినవి', 'Saved on this device')}</h2>
          <div className="divide-y divide-[var(--m-border)]">
            {rows.slice(0, 8).map((row) => (
              <Link key={row.id} href={'/telugu-news/' + (row.categorySlug || 'news') + '/' + row.slug + '-' + row.id} className="m-link-row block">
                <span className="line-clamp-2">{en && row.titleEn ? row.titleEn : row.titleTe}</span>
                <span className="mt-1 block text-[11px] font-medium text-muted">{timeAgo(row.savedAt)}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-muted"><MapPin size={13} /> {t('హోమ్ చూసిన తర్వాత ముఖ్యాంశాలు ఆఫ్‌లైన్‌లో అందుబాటులో ఉంటాయి.', 'Top headlines you viewed stay available offline.')}</p>
    </div>
  );
}
