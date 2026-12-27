'use client';
import { useCallback, useEffect, useState } from 'react';
import { Bookmark, Share2, Volume2, VolumeX } from 'lucide-react';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';
import { api } from '@/lib/client-api';
import { toggleBookmark } from '@/lib/mobile-prefs';

export function ArticleMobileTools({ id, articleSlug, titleTe, titleEn, url, summary, categorySlug, publishedAt, imageUrl }: {
  id: string; articleSlug: string; titleTe: string; titleEn: string | null; url: string; summary: string; categorySlug: string | null; publishedAt: string; imageUrl: string | null;
}) {
  const { slug, prefs, user } = useMobilePrefs();
  const en = prefs.language === 'en';
  const t = useCallback((te: string, english: string) => (en ? english : te), [en]);
  const [saved, setSaved] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      const rows = JSON.parse(window.localStorage.getItem('tn:' + slug + ':bookmarks') ?? '[]') as Array<{ id?: string }>;
      setSaved(Array.isArray(rows) && rows.some((row) => row.id === id));
    } catch { setSaved(false); }
  }, [id, slug]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    api<Array<{ id?: string; articleId?: string }>>('/reader/bookmarks').then((rows) => {
      if (!cancelled && Array.isArray(rows) && rows.some((row) => String(row.articleId ?? row.id) === id)) setSaved(true);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [id, user]);

  useEffect(() => () => { if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel(); }, []);

  const flash = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 1800);
  }, []);

  const onSave = useCallback(() => {
    const next = toggleBookmark(slug, {
      id, titleTe, titleEn, slug: articleSlug, categorySlug, publishedAt,
      savedAt: new Date().toISOString(), imageUrl,
    });
    setSaved(next.saved);
    flash(next.saved ? t('బుక్‌మార్క్ చేయబడింది', 'Saved to bookmarks') : t('బుక్‌మార్క్ తొలగించబడింది', 'Bookmark removed'));
    if (user) void api('/reader/bookmarks/' + id, { method: 'POST' }).catch(() => undefined);
  }, [articleSlug, categorySlug, flash, id, imageUrl, publishedAt, slug, t, titleEn, titleTe, user]);

  const onShare = useCallback(async () => {
    try {
      if (navigator.share) { await navigator.share({ title: titleTe, text: summary, url }); return; }
      await navigator.clipboard.writeText(url);
      flash(t('లింక్ కాపీ అయింది', 'Link copied'));
    } catch { /* cancelled */ }
  }, [flash, summary, t, titleTe, url]);

  const onSpeak = useCallback(() => {
    if (!window.speechSynthesis) { flash(t('ఈ పరికరంలో వాయిస్ అందుబాటులో లేదు', 'Voice is not available on this device')); return; }
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
    window.speechSynthesis.cancel();
    const text = (en && titleEn ? titleEn : titleTe) + '. ' + summary;
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 12000));
    utterance.lang = en ? 'en-IN' : 'te-IN';
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, [en, flash, speaking, summary, t, titleEn, titleTe]);

  return (
    <div className="m-article-tools mt-4 md:hidden" data-article-tools>
      <button type="button" onClick={onSave} aria-pressed={saved} className={'m-chip-btn inline-flex items-center gap-1.5' + (saved ? ' is-active' : '')}>
        <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} /> {saved ? t('సేవ్ అయింది', 'Saved') : t('సేవ్', 'Save')}
      </button>
      <button type="button" onClick={() => void onShare()} className="m-chip-btn inline-flex items-center gap-1.5"><Share2 size={15} /> {t('పంచుకోండి', 'Share')}</button>
      <button type="button" onClick={onSpeak} aria-pressed={speaking} className={'m-chip-btn inline-flex items-center gap-1.5' + (speaking ? ' is-active' : '')}>
        {speaking ? <VolumeX size={15} /> : <Volume2 size={15} />} {speaking ? t('ఆపండి', 'Stop') : t('వినండి', 'Listen')}
      </button>
      {notice ? <span className="m-badge-pill" role="status">{notice}</span> : null}
    </div>
  );
}
