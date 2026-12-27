'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bookmark, CloudOff, Loader2, LogOut, Share2, Trash2, WifiOff } from 'lucide-react';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';
import { usePwa } from '@/components/pwa-register';
import { api } from '@/lib/client-api';
import { readBookmarks, writeBookmarks, type StoredBookmark } from '@/lib/mobile-prefs';
import { timeAgo } from '@/lib/format';
import type { ArticleSummary } from '@/lib/types';

interface ServerBookmark { id?: string; articleId?: string; savedAt?: string; article?: ArticleSummary }

function localHref(row: StoredBookmark): string {
  return '/telugu-news/' + (row.categorySlug || 'news') + '/' + row.slug + '-' + row.id;
}

function toStored(article: ArticleSummary): StoredBookmark {
  return {
    id: article.id, titleTe: article.titleTe, titleEn: article.titleEn ?? null, slug: article.slug,
    categorySlug: article.category?.slug ?? null, publishedAt: article.publishedAt,
    savedAt: new Date().toISOString(), imageUrl: article.image?.url ?? article.imageUrl ?? null,
  };
}

export function BookmarksList() {
  const { slug, prefs, user } = useMobilePrefs();
  const { online } = usePwa();
  const en = prefs.language === 'en';
  const t = useCallback((te: string, english: string) => (en ? english : te), [en]);
  const [local, setLocal] = useState<StoredBookmark[]>([]);
  const [server, setServer] = useState<StoredBookmark[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const syncLocal = useCallback(() => setLocal(readBookmarks(slug)), [slug]);

  useEffect(() => { syncLocal(); }, [syncLocal]);

  const loadServer = useCallback(async () => {
    if (!user) { setServer([]); return; }
    setLoading(true); setError('');
    try {
      const rows = await api<ServerBookmark[]>('/reader/bookmarks');
      setServer((Array.isArray(rows) ? rows : []).flatMap((row) => {
        const article = row.article;
        if (!article) return [];
        return [{ ...toStored(article), savedAt: row.savedAt ?? article.publishedAt }];
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('సేవ్ చేసినవి లోడ్ కాలేదు', 'Could not load saved stories'));
    } finally { setLoading(false); }
  }, [t, user]);

  useEffect(() => { void loadServer(); }, [loadServer]);

  // Server rows win on conflict; local-only rows stay available offline.
  const merged = useMemo(() => {
    const map = new Map<string, { row: StoredBookmark; remote: boolean }>();
    for (const row of local) map.set(row.id, { row, remote: false });
    for (const row of server) map.set(row.id, { row, remote: true });
    return [...map.values()].sort((a, b) => new Date(b.row.savedAt).getTime() - new Date(a.row.savedAt).getTime());
  }, [local, server]);

  async function remove(id: string) {
    writeBookmarks(slug, readBookmarks(slug).filter((row) => row.id !== id));
    syncLocal();
    setServer((rows) => rows.filter((row) => row.id !== id));
    if (user) {
      await api('/reader/bookmarks/' + id, { method: 'POST' }).catch(() => setError(t('సర్వర్ నుంచి తొలగించడం విఫలమైంది', 'Could not remove from your account')));
    }
    setNotice(t('బుక్‌మార్క్ తొలగించబడింది', 'Bookmark removed'));
  }

  async function clearAll() {
    if (!window.confirm(t('ఈ పరికరంలోని అన్ని బుక్‌మార్క్‌లు తొలగించాలా?', 'Clear all bookmarks on this device?'))) return;
    writeBookmarks(slug, []);
    syncLocal();
    setNotice(t('ఈ పరికరంలోని బుక్‌మార్క్‌లు తొలగించబడ్డాయి', 'Local bookmarks cleared'));
  }

  async function share(row: StoredBookmark) {
    const url = new URL(localHref(row), window.location.origin).toString();
    const title = prefs.language === 'en' && row.titleEn ? row.titleEn : row.titleTe;
    try {
      if (navigator.share) { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url);
      setNotice(t('లింక్ కాపీ అయింది', 'Link copied'));
    } catch { /* cancelled */ }
  }

  return (
    <div className="m-page" data-mobile-bookmarks>
      <header>
        <h1 className="m-page-title">{t('సేవ్ చేసిన వార్తలు', 'Saved stories')}</h1>
        <p className="m-page-sub">{t('ఆఫ్‌లైన్‌లోనూ చదవడానికి ఇష్టమైన వార్తలను భద్రపరుచుకోండి.', 'Keep stories you love, ready to read offline too.')}</p>
      </header>

      {online === 'offline' ? <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-[var(--m-surface-soft)] px-3 py-2 text-xs font-bold"><WifiOff size={14} /> {t('ఆఫ్‌లైన్ — ఈ పరికరంలో సేవ్ చేసినవి చూపుతున్నాం', 'Offline — showing stories saved on this device')}</p> : null}
      {notice ? <p className="mt-3 rounded-xl bg-[var(--m-surface-soft)] px-3 py-2 text-xs font-bold" role="status">{notice}</p> : null}
      {error ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700" role="alert">{error}</p> : null}

      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted" aria-live="polite">
          {merged.length} {t('వార్తలు', 'stories')}{user ? t(' · ఖాతాలో సింక్ అయ్యాయి', ' · synced to your account') : ''}
        </p>
        {local.length > 0 ? <button type="button" className="inline-flex items-center gap-1 text-xs font-bold text-brand" onClick={() => void clearAll()}><Trash2 size={13} /> {t('ఈ పరికరంలో తొలగించు', 'Clear on device')}</button> : null}
      </div>

      {loading && !merged.length ? <div className="mt-4 flex justify-center py-10"><Loader2 size={20} className="animate-spin text-brand" /></div> : null}

      {!loading && !merged.length ? (
        <div className="m-empty">
          <Bookmark size={30} className="text-brand" />
          <p className="mt-2 font-bold">{t('ఇంకా బుక్‌మార్క్‌లు లేవు', 'No bookmarks yet')}</p>
          <p className="mt-1 text-sm text-muted">{t('వార్త కార్డ్‌లో ☆ నొక్కి సేవ్ చేయండి. అవి ఆఫ్‌లైన్‌లోనూ ఉంటాయి.', 'Tap ☆ on any story card to save it. Saved stories work offline too.')}</p>
          <Link href="/" className="m-btn mt-4">{t('వార్తలు చదవండి', 'Browse news')}</Link>
        </div>
      ) : null}

      <div className="mt-3 space-y-2.5">
        {merged.map(({ row, remote }) => (
          <article key={row.id} className="m-row" data-bookmark-id={row.id}>
            <Link href={localHref(row)} prefetch={false} className="flex min-w-0 flex-1 gap-3">
              {row.imageUrl ? <img src={row.imageUrl} alt="" loading="lazy" className="m-row-img" /> : <div className="m-row-img m-card-placeholder" />}
              <div className="min-w-0 flex-1">
                <div className="m-card-meta">
                  <span className="m-badge-pill"><Bookmark size={11} /> {remote ? t('ఖాతాలో', 'Account') : t('ఈ పరికరంలో', 'Device')}</span>
                  <span className="ml-auto">{timeAgo(row.savedAt)}</span>
                </div>
                <h2 className="m-row-title">{prefs.language === 'en' && row.titleEn ? row.titleEn : row.titleTe}</h2>
                <p className="mt-1 text-[11px] text-muted">{timeAgo(row.publishedAt)}</p>
              </div>
            </Link>
            <div className="flex flex-col gap-1 self-start">
              <button type="button" className="m-action-btn m-action-btn-sm" onClick={() => void share(row)} aria-label={t('పంచుకోండి', 'Share story')}><Share2 size={14} /></button>
              <button type="button" className="m-action-btn m-action-btn-sm" onClick={() => void remove(row.id)} aria-label={t('తొలగించు', 'Remove bookmark')}><Trash2 size={14} /></button>
            </div>
          </article>
        ))}
      </div>

      {!user ? (
        <section className="m-section">
          <h2 className="m-section-title"><CloudOff size={16} /> {t('ఖాతాలో సేవ్ చేయండి', 'Keep them in your account')}</h2>
          <p className="text-sm text-muted">{t('ఉచిత రీడర్ ఖాతాతో బుక్‌మార్క్‌లు అన్ని పరికరాల్లో సింక్ అవుతాయి.', 'With a free reader account your bookmarks sync across all your devices.')}</p>
          <Link href="/profile?next=%2Fbookmarks" className="m-btn mt-3"><LogOut size={15} /> {t('సైన్ ఇన్ చేయండి', 'Sign in')}</Link>
        </section>
      ) : null}
    </div>
  );
}
