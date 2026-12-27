'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { LayoutGrid, Loader2 } from 'lucide-react';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';
import { api } from '@/lib/client-api';
import { feedQuery, optimizedImageFrom, summaryFor, titleFor, type MobileFeedMode } from '@/lib/mobile-prefs';
import { articleHref, timeAgo } from '@/lib/format';
import type { ArticleSummary, Category, MobileFeedResponse, TenantPublicConfig } from '@/lib/types';

const MODES: Array<{ key: MobileFeedMode; te: string; en: string }> = [
  { key: 'latest', te: 'తాజా', en: 'Latest' }, { key: 'trending', te: 'ట్రెండింగ్', en: 'Trending' },
  { key: 'for-you', te: 'మీ కోసం', en: 'For you' }, { key: 'breaking', te: 'బ్రేకింగ్', en: 'Breaking' },
];
const PAGE_SIZE = 10;

export function SectionFeed({ config, initialCategory }: { config: TenantPublicConfig; initialCategory?: string }) {
  const { prefs, updatePrefs, toggleLanguage } = useMobilePrefs();
  const en = prefs.language === 'en';
  const t = useCallback((te: string, english: string) => (en ? english : te), [en]);
  const [category, setCategory] = useState<string>(initialCategory ?? 'all');
  const [mode, setMode] = useState<MobileFeedMode>('latest');
  const [items, setItems] = useState<ArticleSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);
  const sentinel = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async (nextPage: number, append: boolean) => {
    const current = ++seq.current;
    if (append) setLoadingMore(true); else setLoading(true);
    setError('');
    try {
      const query = feedQuery({
        mode,
        page: nextPage,
        pageSize: PAGE_SIZE,
        categories: category === 'all' ? undefined : [category],
      });
      const response = await api<MobileFeedResponse>('/public/mobile-feed?' + query);
      if (current !== seq.current) return;
      const nextItems = Array.isArray(response.items) ? response.items : [];
      setItems((previous) => {
        if (!append) return nextItems;
        const seen = new Set(previous.map((item) => item.id));
        return [...previous, ...nextItems.filter((item) => !seen.has(item.id))];
      });
      setPage(nextPage);
      setTotalPages(Math.max(1, response.totalPages || 1));
      setTotal(Number(response.total ?? nextItems.length));
    } catch (err) {
      if (current === seq.current) setError(err instanceof Error ? err.message : t('వార్తలు లోడ్ కాలేదు', 'Could not load stories'));
    } finally {
      if (current === seq.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [category, mode, t]);

  useEffect(() => { void load(1, false); }, [load]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !loading && !loadingMore && page < totalPages) void load(page + 1, true);
    }, { rootMargin: '240px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [load, loading, loadingMore, page, totalPages]);

  const activeCategory = useMemo(() => config.categories.find((item) => item.slug === category) ?? null, [category, config.categories]);

  function pickCategory(next: string) {
    setCategory(next);
    if (next === 'all') return;
    const categories = prefs.categories.includes(next) ? prefs.categories : [next];
    if (categories.join(',') !== prefs.categories.join(',')) updatePrefs({ categories: categories.slice(0, 20) });
  }

  return (
    <div className="m-page" data-mobile-section>
      <header>
        <h1 className="m-page-title">{t('విభాగాలు', 'Sections')}</h1>
        <p className="m-page-sub">{t('మీకు నచ్చిన విభాగం ఎంచుకుని చదవండి. ఎంచుకున్నవి మీ ఫీడ్‌కు కూడా వస్తాయి.', 'Pick a section to browse. Your picks also shape your For You feed.')}</p>
      </header>

      <div className="m-chip-row mt-4" role="group" aria-label={t('విభాగం', 'Category')}>
        <button type="button" className={'m-chip-btn' + (category === 'all' ? ' is-active' : '')} aria-pressed={category === 'all'} onClick={() => pickCategory('all')}><LayoutGrid size={13} className="mr-1 inline" />{t('అన్నీ', 'All')}</button>
        {config.categories.map((item: Category) => (
          <button key={item.id} type="button" className={'m-chip-btn' + (category === item.slug ? ' is-active' : '')} aria-pressed={category === item.slug} onClick={() => pickCategory(item.slug)}>
            {en ? item.nameEn : item.nameTe}
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <div className="m-chip-row flex-1" role="group" aria-label={t('సార్ట్', 'Sort')}>
          {MODES.map((item) => (
            <button key={item.key} type="button" className={'m-chip-btn' + (mode === item.key ? ' is-active' : '')} aria-pressed={mode === item.key} onClick={() => setMode(item.key)}>{t(item.te, item.en)}</button>
          ))}
        </div>
        <button type="button" className="m-chip-btn" onClick={toggleLanguage}>{en ? 'తె' : 'EN'}</button>
      </div>

      <p className="mt-3 text-xs font-semibold text-muted" aria-live="polite">
        {loading ? t('లోడ్ అవుతోంది…', 'Loading…') : t(total + ' వార్తలు' + (activeCategory ? ' · ' + (en ? activeCategory.nameEn : activeCategory.nameTe) : ''), total + ' stories' + (activeCategory ? ' · ' + activeCategory.nameEn : ''))}
      </p>

      {error && !items.length ? (
        <div className="m-empty">
          <p className="font-bold">{t('లోడ్ కాలేదు', 'Could not load')}</p><p className="mt-1 text-sm text-muted">{error}</p>
          <button type="button" className="m-btn mt-4" onClick={() => void load(1, false)}>{t('మళ్లీ ప్రయత్నించండి', 'Try again')}</button>
        </div>
      ) : null}

      {!loading && !error && !items.length ? (
        <div className="m-empty"><p className="font-bold">{t('ఈ విభాగంలో వార్తలు లేవు', 'No stories in this section yet')}</p></div>
      ) : null}

      <div className="mt-3 space-y-2.5" data-mobile-list>
        {items.map((article) => {
          const image = optimizedImageFrom(article);
          const heading = titleFor(article, prefs.language);
          const summary = summaryFor(article, prefs.language);
          return (
            <article key={article.id} className="m-row" data-article-id={article.id}>
              <Link href={articleHref(article)} prefetch={false} className="flex min-w-0 flex-1 gap-3">
                {image ? <img src={image.src} srcSet={image.srcSet} sizes="96px" alt={article.image?.alt ?? heading} loading="lazy" className="m-row-img" /> : <div className="m-row-img m-card-placeholder" />}
                <div className="min-w-0 flex-1">
                  <div className="m-card-meta">
                    {article.category ? <span className="m-card-cat" style={{ color: article.category.color }}>{en ? article.category.nameEn : article.category.nameTe}</span> : null}
                    <span>{timeAgo(article.publishedAt)}</span>
                  </div>
                  <h2 className="m-row-title">{heading}</h2>
                  {summary ? <p className="m-row-summary">{summary}</p> : null}
                </div>
              </Link>
            </article>
          );
        })}
        {loading && !items.length ? <div className="skeleton h-24 w-full rounded-xl" /> : null}
        <div ref={sentinel} className="flex justify-center py-3">{loadingMore ? <Loader2 size={20} className="animate-spin text-brand" /> : null}</div>
      </div>
    </div>
  );
}
