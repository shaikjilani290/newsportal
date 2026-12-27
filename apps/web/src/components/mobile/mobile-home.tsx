'use client';
import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUp, ChevronDown, ChevronUp, Languages, List, Loader2, Moon, Radio, RefreshCw, Share2,
  Sparkles, Sun, Volume2, VolumeX, WifiOff, Zap,
} from 'lucide-react';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';
import { usePwa } from '@/components/pwa-register';
import { api } from '@/lib/client-api';
import {
  feedQuery, optimizedImageFrom, readingMinutesLabel, summaryFor, titleFor, toggleBookmark,
  type MobilePrefs,
} from '@/lib/mobile-prefs';
import { articleHref, timeAgo } from '@/lib/format';
import type { ArticleSummary, MobileFeedResponse } from '@/lib/types';

const TABS: Array<{ mode: MobileFeedMode; labelTe: string; labelEn: string; icon: typeof Zap }> = [
  { mode: 'for-you', labelTe: 'మీ కోసం', labelEn: 'For you', icon: Sparkles },
  { mode: 'latest', labelTe: 'తాజా', labelEn: 'Latest', icon: Zap },
  { mode: 'trending', labelTe: 'ట్రెండింగ్', labelEn: 'Trending', icon: ArrowUp },
  { mode: 'breaking', labelTe: 'బ్రేకింగ్', labelEn: 'Breaking', icon: Radio },
];
type MobileFeedMode = 'for-you' | 'latest' | 'trending' | 'breaking';
const PAGE_SIZE = 6;

function stripSummary(text: string): string { return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }

export function MobileHome({ categoryMap }: { categoryMap: Record<string, string> }) {
  const router = useRouter();
  const { slug, prefs, updatePrefs, toggleTheme, toggleView, toggleLanguage, user } = useMobilePrefs();
  const { online } = usePwa();
  const [mode, setMode] = useState<MobileFeedMode>('for-you');
  const [items, setItems] = useState<ArticleSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [active, setActive] = useState(0);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState('');
  const feedRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const touchStartY = useRef(0);
  const touchStartX = useRef(0);
  const pullArmed = useRef(false);
  const requestSeq = useRef(0);
  const noticeTimer = useRef<number | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  const flash = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 1800);
  }, []);

  useEffect(() => () => { if (noticeTimer.current) window.clearTimeout(noticeTimer.current); }, []);

  const feedUrl = useCallback((nextMode: MobileFeedMode, nextPage: number) => {
    const query = feedQuery({
      mode: nextMode, page: nextPage, pageSize: PAGE_SIZE,
      state: nextMode === 'for-you' ? prefs.state : undefined,
      district: nextMode === 'for-you' ? prefs.district : undefined,
      categories: nextMode === 'for-you' ? prefs.categories : undefined,
    });
    return '/public/mobile-feed?' + query;
  }, [prefs.state, prefs.district, prefs.categories]);

  const loadFirst = useCallback(async (nextMode: MobileFeedMode, isRefresh = false) => {
    const seq = ++requestSeq.current;
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const response = await api<MobileFeedResponse>(feedUrl(nextMode, 1));
      if (seq !== requestSeq.current) return;
      setItems(Array.isArray(response.items) ? response.items : []);
      setPage(1);
      setTotalPages(Math.max(1, response.totalPages || 1));
      setActive(0);
      feedRef.current?.scrollTo({ top: 0 });
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(err instanceof Error ? err.message : 'వార్తలు లోడ్ కాలేదు');
    } finally {
      if (seq === requestSeq.current) { setLoading(false); setRefreshing(false); }
    }
  }, [feedUrl]);

  useEffect(() => {
    void loadFirst(mode);
    return () => { requestSeq.current += 1; };
  }, [mode, loadFirst]);

  // Local bookmarks hydrate from namespaced storage so saved state survives reloads/offline.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('tn:' + slug + ':bookmarks');
      const rows = raw ? JSON.parse(raw) as Array<{ id?: string }> : [];
      setSavedIds(new Set(Array.isArray(rows) ? rows.map((row) => String(row.id ?? '')).filter(Boolean) : []));
    } catch { setSavedIds(new Set()); }
  }, [slug]);

  // Merge server-side bookmarks once the reader is known.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    api<Array<{ id?: string; articleId?: string }>>('/reader/bookmarks').then((rows) => {
      if (cancelled || !Array.isArray(rows)) return;
      setSavedIds((current) => {
        const next = new Set(current);
        for (const row of rows) {
          const id = String(row.articleId ?? row.id ?? '');
          if (id) next.add(id);
        }
        return next;
      });
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    setSpeakingId(null);
  }, [active, mode]);

  useEffect(() => () => { if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel(); }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || loading || page >= totalPages) return;
    const seq = requestSeq.current;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const response = await api<MobileFeedResponse>(feedUrl(mode, nextPage));
      if (seq !== requestSeq.current) return;
      setItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...(Array.isArray(response.items) ? response.items : []).filter((item) => !seen.has(item.id))];
      });
      setPage(nextPage);
      setTotalPages(Math.max(nextPage, response.totalPages || 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'మరిన్ని వార్తలు లోడ్ కాలేదు');
    } finally { setLoadingMore(false); }
  }, [feedUrl, loading, loadingMore, mode, page, totalPages]);

  // Infinite scroll near the end of the list (list view) and near the last deck card.
  const onScroll = useCallback(() => {
    const node = feedRef.current;
    if (!node) return;
    if (prefs.viewMode === 'list') {
      if (node.scrollTop + node.clientHeight >= node.scrollHeight - 280) void loadMore();
      return;
    }
    const height = node.clientHeight || 1;
    const index = Math.floor(node.scrollTop / height + 0.35);
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    if (clamped !== active) setActive(clamped);
    if (clamped >= items.length - 2) void loadMore();
  }, [active, items.length, loadMore, prefs.viewMode]);

  const goTo = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    const node = feedRef.current;
    const target = cardRefs.current[clamped];
    if (node && target) node.scrollTo({ top: target.offsetTop, behavior: 'smooth' });
    setActive(clamped);
  }, [items.length]);

  // Keep the focused card when switching between swipe and list layouts.
  useEffect(() => {
    const node = feedRef.current;
    if (!node) return;
    const current = activeRef.current;
    if (prefs.viewMode === 'list') {
      node.scrollTo({ top: current * 108 });
      return;
    }
    const target = cardRefs.current[current];
    if (target) node.scrollTo({ top: target.offsetTop });
  }, [prefs.viewMode]);

  useEffect(() => {
    const node = feedRef.current;
    if (!node || prefs.viewMode !== 'short') return;
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key === 'ArrowDown' || event.key === 'PageDown') { event.preventDefault(); goTo(active + 1); }
      if (event.key === 'ArrowUp' || event.key === 'PageUp') { event.preventDefault(); goTo(active - 1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, goTo, prefs.viewMode]);

  // Pull-to-refresh when already at the top of the deck.
  const onTouchStart = useCallback((event: React.TouchEvent) => {
    const node = feedRef.current;
    touchStartY.current = event.touches[0]?.clientY ?? 0;
    touchStartX.current = event.touches[0]?.clientX ?? 0;
    pullArmed.current = Boolean(node && node.scrollTop <= 4 && prefs.viewMode === 'short');
  }, [prefs.viewMode]);
  const onTouchEnd = useCallback((event: React.TouchEvent) => {
    if (!pullArmed.current) return;
    const endY = event.changedTouches[0]?.clientY ?? touchStartY.current;
    const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
    const deltaY = endY - touchStartY.current;
    const deltaX = Math.abs(endX - touchStartX.current);
    pullArmed.current = false;
    if (deltaY > 90 && deltaY > deltaX * 1.4 && !refreshing) void loadFirst(mode, true);
  }, [loadFirst, mode, refreshing]);

  const toggleSave = useCallback((article: ArticleSummary) => {
    const next = toggleBookmark(slug, {
      id: article.id, titleTe: article.titleTe, titleEn: article.titleEn ?? null, slug: article.slug,
      categorySlug: article.category?.slug ?? null, publishedAt: article.publishedAt,
      savedAt: new Date().toISOString(), imageUrl: optimizedImageFrom(article)?.src ?? null,
    });
    setSavedIds(new Set(next.rows.map((row) => row.id)));
    flash(next.saved ? 'బుక్‌మార్క్ చేయబడింది' : 'బుక్‌మార్క్ తొలగించబడింది');
    if (user) {
      api('/reader/bookmarks/' + article.id, { method: 'POST' }).catch(() => undefined);
    }
  }, [flash, slug, user]);

  const share = useCallback(async (article: ArticleSummary) => {
    const href = articleHref(article);
    const url = typeof window !== 'undefined' ? new URL(href, window.location.origin).toString() : href;
    const payload = { title: titleFor(article, prefs.language), text: stripSummary(summaryFor(article, prefs.language)), url };
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share(payload);
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        flash('లింక్ కాపీ అయింది');
        return;
      }
      flash(url);
    } catch { /* user cancelled share */ }
  }, [flash, prefs.language]);

  const speak = useCallback((article: ArticleSummary) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      flash('ఈ పరికరంలో వాయిస్ అందుబాటులో లేదు');
      return;
    }
    if (speakingId === article.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const text = titleFor(article, prefs.language) + '. ' + stripSummary(summaryFor(article, prefs.language));
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = prefs.language === 'en' ? 'en-IN' : 'te-IN';
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(article.id);
    window.speechSynthesis.speak(utterance);
  }, [flash, prefs.language, speakingId]);

  useEffect(() => {
    const next = items[active + 1];
    if (next) router.prefetch(articleHref(next));
  }, [active, items, router]);

  const label = useCallback((te: string, en: string) => (prefs.language === 'en' ? en : te), [prefs.language]);
  const themeIcon = prefs.theme === 'dark' ? <Sun size={17} /> : prefs.theme === 'light' ? <Moon size={17} /> : <Moon size={17} />;
  const activeCategoryNames = useMemo(() => prefs.categories.map((slugKey) => categoryMap[slugKey] ?? slugKey), [prefs.categories, categoryMap]);
  const safeActive = Math.min(active, Math.max(0, items.length - 1));

  return (
    <div className="m-home" data-mobile-home>
      <div className="m-home-bar" data-mobile-home-bar>
        <div className="m-tabs" role="tablist" aria-label={label('ఫీడ్ విభాగాలు', 'Feed sections')}>
          {TABS.map(({ mode: tabMode, labelTe, labelEn, icon: Icon }) => (
            <button
              key={tabMode}
              type="button"
              role="tab"
              aria-selected={mode === tabMode}
              onClick={() => setMode(tabMode)}
              className={'m-tab' + (mode === tabMode ? ' is-active' : '')}
            >
              <Icon size={14} /><span>{label(labelTe, labelEn)}</span>
            </button>
          ))}
        </div>
        <div className="m-home-tools">
          <button type="button" className="m-icon-btn" onClick={toggleLanguage} aria-label={label('భాష మార్చండి', 'Switch language')} title={label('భాష', 'Language')}><Languages size={16} /><span className="text-[10px] font-bold">{prefs.language === 'te' ? 'తె' : 'EN'}</span></button>
          <button type="button" className="m-icon-btn" onClick={toggleTheme} aria-label={label('థీమ్ మార్చండి', 'Switch theme')} title={prefs.theme}><span className="sr-only">{prefs.theme}</span>{themeIcon}</button>
          <button type="button" className="m-icon-btn" onClick={toggleView} aria-label={prefs.viewMode === 'short' ? label('జాబితా వీక్షణ', 'List view') : label('స్వైప్ వీక్షణ', 'Swipe view')} title={prefs.viewMode}><List size={16} /></button>
          <button type="button" className="m-icon-btn" onClick={() => void loadFirst(mode, true)} aria-label={label('రిఫ్రెష్', 'Refresh')} title={label('రిఫ్రెష్', 'Refresh')}><RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /></button>
        </div>
      </div>

      {mode === 'for-you' ? (
        <div className="m-context-strip">
          <span>{label('మీ ఆసక్తులు:', 'Your interests:')}</span>
          {activeCategoryNames.length ? activeCategoryNames.slice(0, 3).map((name) => <span key={name} className="m-chip is-soft">{name}</span>) : <span className="m-chip is-soft">{label('అన్ని వార్తలు', 'All news')}</span>}
          {prefs.district || prefs.state ? <span className="m-chip is-soft">{prefs.district || prefs.state}</span> : null}
          <Link href="/profile" className="m-context-edit">{label('మార్చండి', 'Edit')}</Link>
        </div>
      ) : null}

      {online === 'offline' ? (
        <div className="m-offline-banner" role="status"><WifiOff size={14} /> {label('ఆఫ్‌లైన్ — క్యాష్ చేసిన వార్తలు చూపుతున్నాం', 'Offline — showing saved headlines')}</div>
      ) : null}
      {notice ? <div className="m-toast" role="status">{notice}</div> : null}

      {loading && !items.length ? (
        <div className="m-feed" aria-busy="true">
          <div className="m-card m-skeleton-card"><div className="skeleton h-full w-full rounded-xl" /></div>
          <div className="m-card m-skeleton-card"><div className="skeleton h-full w-full rounded-xl" /></div>
        </div>
      ) : null}

      {!loading && error && !items.length ? (
        <div className="m-empty" role="alert">
          <p className="font-bold">{label('వార్తలు లోడ్ కాలేదు', 'Could not load news')}</p>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <button type="button" onClick={() => void loadFirst(mode)} className="mt-4 rounded bg-brand px-4 py-2 text-sm font-bold text-white">{label('మళ్లీ ప్రయత్నించండి', 'Try again')}</button>
        </div>
      ) : null}

      {!loading && !error && !items.length ? (
        <div className="m-empty">
          <p className="font-bold">{label('ఈ విభాగంలో వార్తలు లేవు', 'No stories in this section yet')}</p>
          {mode === 'breaking' ? <p className="mt-1 text-sm text-muted">{label('బ్రేకింగ్ అప్‌డేట్లు వచ్చినప్పుడు ఇక్కడ కనిపిస్తాయి.', 'Breaking updates will appear here as they happen.')}</p> : null}
          {mode === 'for-you' && (prefs.categories.length || prefs.district || prefs.state) ? (
            <button type="button" onClick={() => updatePrefs({ categories: [], district: '', state: '' })} className="mt-4 rounded border border-line bg-white px-4 py-2 text-sm font-bold">{label('అన్ని వార్తలు చూపండి', 'Show all news')}</button>
          ) : null}
        </div>
      ) : null}

      {items.length ? (
        prefs.viewMode === 'list' ? (
          <div className="m-list" ref={feedRef} onScroll={onScroll} data-mobile-feed="list">
            {items.map((article) => <MobileListRow key={article.id} article={article} prefs={prefs} saved={savedIds.has(article.id)} onSave={() => toggleSave(article)} onShare={() => void share(article)} />)}
            {loadingMore ? <div className="flex justify-center py-4"><Loader2 className="animate-spin text-brand" size={20} /></div> : null}
          </div>
        ) : (
          <div
            className="m-feed"
            ref={feedRef}
            onScroll={onScroll}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            data-mobile-feed="short"
            tabIndex={0}
            aria-label={label('స్వైప్ చేసి చదవండి', 'Swipe through the news')}
          >
            {items.map((article, index) => (
              <SwipeCard
                key={article.id}
                ref={(node) => { cardRefs.current[index] = node; }}
                article={article}
                index={index}
                total={items.length}
                prefs={prefs}
                saved={savedIds.has(article.id)}
                speaking={speakingId === article.id}
                eager={index <= 1}
                onSave={() => toggleSave(article)}
                onShare={() => void share(article)}
                onSpeak={() => speak(article)}
              />
            ))}
            {loadingMore ? <div className="m-card m-skeleton-card"><div className="skeleton flex h-full w-full items-center justify-center rounded-xl"><Loader2 className="animate-spin text-brand" size={22} /></div></div> : null}
            {page >= totalPages && items.length >= PAGE_SIZE ? (
              <div className="m-card m-feed-end">
                <p className="text-lg font-black">{label('ఇంతవరకే', "You're all caught up")}</p>
                <p className="mt-1 text-sm text-muted">{label('మళ్లీ రిఫ్రెష్ చేయండి లేదా మీ కోసం ఫీడ్ మార్చండి.', 'Refresh for more or tune your For You interests.')}</p>
                <button type="button" onClick={() => void loadFirst(mode, true)} className="mt-4 rounded bg-brand px-4 py-2 text-sm font-bold text-white">{label('రిఫ్రెష్', 'Refresh')}</button>
              </div>
            ) : null}
          </div>
        )
      ) : null}

      {prefs.viewMode === 'short' && items.length > 1 ? (
        <div className="m-deck-controls">
          <button type="button" className="m-deck-btn" onClick={() => goTo(safeActive - 1)} disabled={safeActive <= 0} aria-label={label('మునుపటి వార్త', 'Previous story')}><ChevronUp size={19} /></button>
          <span className="m-deck-count">{Math.min(items.length, safeActive + 1)} / {items.length}</span>
          <button type="button" className="m-deck-btn" onClick={() => goTo(safeActive + 1)} disabled={safeActive >= items.length - 1} aria-label={label('తర్వాతి వార్త', 'Next story')}><ChevronDown size={19} /></button>
        </div>
      ) : null}

      {loadingMore && prefs.viewMode === 'short' ? (
        <div className="m-scroll-hint" aria-live="polite"><ChevronDown size={14} className="animate-bounce" /> {label('మరిన్ని వార్తలు లోడ్ అవుతున్నాయి', 'Loading more stories')}</div>
      ) : null}

      {prefs.viewMode === 'short' && items.length > 0 && safeActive < items.length - 1 ? (
        <button type="button" className="m-next-hint" onClick={() => goTo(safeActive + 1)} aria-label={label('తర్వాతి వార్తకు వెళ్లండి', 'Go to next story')}>
          <ChevronDown size={16} />
        </button>
      ) : null}
    </div>
  );
}

interface SwipeCardProps {
  article: ArticleSummary;
  index: number;
  total: number;
  prefs: MobilePrefs;
  saved: boolean;
  speaking: boolean;
  eager: boolean;
  onSave: () => void;
  onShare: () => void;
  onSpeak: () => void;
}

const SwipeCard = forwardRef<HTMLElement, SwipeCardProps>(function SwipeCard({ article, index, total, prefs, saved, speaking, eager, onSave, onShare, onSpeak }, ref) {
  const image = optimizedImageFrom(article);
  const title = titleFor(article, prefs.language);
  const summary = summaryFor(article, prefs.language);
  return (
    <article ref={ref} className="m-card" data-mobile-card data-article-id={article.id} aria-label={title}>
      <Link href={articleHref(article)} className="m-card-link" prefetch={false}>
        <div className="m-card-media">
          {image ? (
            <img
              src={image.src}
              srcSet={image.srcSet}
              sizes="100vw"
              alt={article.image?.alt ?? title}
              loading={eager ? 'eager' : 'lazy'}
              fetchPriority={eager ? 'high' : 'auto'}
              decoding="async"
              className="m-card-img"
            />
          ) : (
            <div className="m-card-img m-card-placeholder" />
          )}
          <div className="m-card-gradient" aria-hidden="true" />
          <div className="m-card-badges">
            {article.isBreaking ? <span className="m-badge m-badge-breaking"><Radio size={11} /> {prefs.language === 'en' ? 'Breaking' : 'బ్రేకింగ్'}</span> : null}
            {article.isPremium ? <span className="m-badge m-badge-premium">{prefs.language === 'en' ? 'Premium' : 'ప్రీమియం'}</span> : null}
            <span className="m-badge m-badge-dot" aria-hidden="true">{index + 1}/{total}</span>
          </div>
        </div>
        <div className="m-card-body">
          <div className="m-card-meta">
            {article.category ? <span className="m-card-cat" style={{ color: article.category.color }}>{prefs.language === 'en' ? article.category.nameEn : article.category.nameTe}</span> : null}
            {article.district ? <span className="m-card-district">· {article.district.name}</span> : null}
            <span className="ml-auto">{timeAgo(article.publishedAt)}</span>
          </div>
          <h2 className="m-card-title">{title}</h2>
          {summary ? <p className="m-card-summary">{summary}</p> : null}
          <div className="m-card-footer">
            <span>{readingMinutesLabel(article.readingMinutes, prefs.language)}</span>
            <span>·</span>
            <span>{article.views.toLocaleString(prefs.language === 'en' ? 'en-IN' : 'te-IN')} {prefs.language === 'en' ? 'reads' : 'పాఠకులు'}</span>
            <span className="m-card-cta">{prefs.language === 'en' ? 'Read full story' : 'పూర్తి వార్త చదవండి'} →</span>
          </div>
        </div>
      </Link>
      <div className="m-card-actions" data-no-link>
        <button type="button" onClick={onSave} className={'m-action-btn' + (saved ? ' is-saved' : '')} aria-label={saved ? 'Remove bookmark' : 'Save story'} aria-pressed={saved}>{saved ? '★' : '☆'}</button>
        <button type="button" onClick={onShare} className="m-action-btn" aria-label="Share story"><Share2 size={16} /></button>
        <button type="button" onClick={onSpeak} className={'m-action-btn' + (speaking ? ' is-speaking' : '')} aria-label={speaking ? 'Stop listening' : 'Listen to story'} aria-pressed={speaking}>{speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
      </div>
    </article>
  );
});

interface RowProps {
  article: ArticleSummary;
  prefs: MobilePrefs;
  saved: boolean;
  onSave: () => void;
  onShare: () => void;
}

function MobileListRow({ article, prefs, saved, onSave, onShare }: RowProps) {
  const image = optimizedImageFrom(article);
  const title = titleFor(article, prefs.language);
  const summary = summaryFor(article, prefs.language);
  return (
    <article className="m-row" data-mobile-card data-article-id={article.id}>
      <Link href={articleHref(article)} prefetch={false} className="flex min-w-0 flex-1 gap-3">
        {image ? <img src={image.src} srcSet={image.srcSet} sizes="96px" alt={article.image?.alt ?? title} loading="lazy" className="m-row-img" /> : <div className="m-row-img m-card-placeholder" />}
        <div className="min-w-0 flex-1">
          <div className="m-card-meta">
            {article.category ? <span className="m-card-cat" style={{ color: article.category.color }}>{prefs.language === 'en' ? article.category.nameEn : article.category.nameTe}</span> : null}
            <span>{timeAgo(article.publishedAt)}</span>
          </div>
          <h3 className="m-row-title">{title}</h3>
          {summary ? <p className="m-row-summary">{summary}</p> : null}
        </div>
      </Link>
      <div className="flex flex-col gap-1 self-start" data-no-link>
        <button type="button" onClick={onSave} className={'m-action-btn m-action-btn-sm' + (saved ? ' is-saved' : '')} aria-label={saved ? 'Remove bookmark' : 'Save story'}>{saved ? '★' : '☆'}</button>
        <button type="button" onClick={onShare} className="m-action-btn m-action-btn-sm" aria-label="Share story"><Share2 size={14} /></button>
      </div>
    </article>
  );
}
