'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, MapPin } from 'lucide-react';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';
import { api } from '@/lib/client-api';
import { feedQuery, optimizedImageFrom, summaryFor, titleFor } from '@/lib/mobile-prefs';
import { articleHref, timeAgo } from '@/lib/format';
import type { ArticleSummary, District, MobileFeedResponse, TenantPublicConfig } from '@/lib/types';

const PAGE_SIZE = 10;

export function LocalFeed({ config }: { config: TenantPublicConfig }) {
  const { prefs, updatePrefs } = useMobilePrefs();
  const en = prefs.language === 'en';
  const t = useCallback((te: string, english: string) => (en ? english : te), [en]);
  const states = useMemo(() => Array.from(new Set(config.districts.map((district) => district.state).filter(Boolean))), [config.districts]);
  const [state, setState] = useState(prefs.state || states[0] || '');
  const [district, setDistrict] = useState(prefs.district || '');
  const [area, setArea] = useState(prefs.area || '');
  const [appliedArea, setAppliedArea] = useState(prefs.area || '');
  const [items, setItems] = useState<ArticleSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);
  const sentinel = useRef<HTMLDivElement | null>(null);

  const districts: District[] = useMemo(
    () => (state ? config.districts.filter((item) => item.state === state) : config.districts),
    [config.districts, state],
  );

  // Keep chips aligned when preferences are changed elsewhere (e.g. home or profile).
  useEffect(() => {
    if (prefs.state && prefs.state !== state) setState(prefs.state);
    if (prefs.district && prefs.district !== district) setDistrict(prefs.district);
  }, [prefs.state, prefs.district, state, district]);

  const load = useCallback(async (nextPage: number, append: boolean) => {
    const current = ++seq.current;
    if (append) setLoadingMore(true); else setLoading(true);
    setError('');
    try {
      const query = feedQuery({
        mode: 'latest',
        page: nextPage,
        pageSize: PAGE_SIZE,
        district: district || undefined,
        state: district ? undefined : (state || undefined),
        q: appliedArea || undefined,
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
  }, [appliedArea, district, state, t]);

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

  function chooseState(next: string) {
    setState(next); setDistrict('');
    updatePrefs({ state: next, district: '' });
  }
  function chooseDistrict(next: string) {
    setDistrict(next);
    updatePrefs({ district: next, state });
  }
  function applyArea(event: React.FormEvent) {
    event.preventDefault();
    const value = area.trim().slice(0, 80);
    setAppliedArea(value);
    updatePrefs({ area: value });
  }

  const districtName = config.districts.find((item) => item.slug === district)?.name ?? '';
  const stateName = states.find((item) => item === state) ?? state;

  return (
    <div className="m-page" data-mobile-local>
      <header>
        <h1 className="m-page-title">{t('మీ స్థానిక వార్తలు', 'Your local news')}</h1>
        <p className="m-page-sub">{t('మీ జిల్లా, ఏరియా వార్తలు మొదట. ఎంపిక మీ ఫీడ్‌కు కూడా వర్తిస్తుంది.', 'Stories from your district and area come first. Your choice also shapes your feed.')}</p>
      </header>

      <section className="m-section">
        <h2 className="m-section-title"><MapPin size={16} /> {t('రాష్ట్రం', 'State')}</h2>
        <div className="m-chip-row" role="group" aria-label={t('రాష్ట్రం', 'State')}>
          {states.map((item) => (
            <button key={item} type="button" className={'m-chip-btn' + (state === item ? ' is-active' : '')} aria-pressed={state === item} onClick={() => chooseState(item)}>{item}</button>
          ))}
        </div>
        <h2 className="m-section-title mt-4">{t('జిల్లా', 'District')}</h2>
        <div className="m-chip-row" role="group" aria-label={t('జిల్లా', 'District')}>
          <button type="button" className={'m-chip-btn' + (!district ? ' is-active' : '')} aria-pressed={!district} onClick={() => chooseDistrict('')}>{t('అన్నీ', 'All')}</button>
          {districts.map((item) => (
            <button key={item.id} type="button" className={'m-chip-btn' + (district === item.slug ? ' is-active' : '')} aria-pressed={district === item.slug} onClick={() => chooseDistrict(item.slug)}>{item.name}</button>
          ))}
        </div>
        <form className="mt-4 flex items-end gap-2" onSubmit={applyArea}>
          <label className="m-field min-w-0 flex-1">
            <span className="m-label">{t('ఏరియా / కాలనీ', 'Area / locality')}</span>
            <input className="m-input" value={area} maxLength={80} placeholder={t('ఉదా: కుకట్‌పల్లి', 'e.g. Kukatpally')} onChange={(event) => setArea(event.target.value)} />
          </label>
          <button type="submit" className="m-btn">{t('వెతకండి', 'Search')}</button>
        </form>
        {appliedArea ? (
          <p className="mt-2 text-xs text-muted">
            “{appliedArea}” — {t('ఈ పదం ఉన్న స్థానిక వార్తలు. ', 'local stories matching this term. ')}
            <button type="button" className="font-bold text-brand" onClick={() => { setArea(''); setAppliedArea(''); updatePrefs({ area: '' }); }}>{t('తొలగించు', 'Clear')}</button>
          </p>
        ) : null}
      </section>

      <div className="mt-4 flex items-center justify-between gap-2">
        <p className="text-sm font-bold">{district ? districtName : stateName || t('అన్ని జిల్లాలు', 'All districts')}</p>
        <p className="text-xs font-semibold text-muted" aria-live="polite">{loading ? t('లోడ్ అవుతోంది…', 'Loading…') : t(total + ' వార్తలు', total + ' stories')}</p>
      </div>

      {error && !items.length ? (
        <div className="m-empty">
          <p className="font-bold">{t('లోడ్ కాలేదు', 'Could not load')}</p><p className="mt-1 text-sm text-muted">{error}</p>
          <button type="button" className="m-btn mt-4" onClick={() => void load(1, false)}>{t('మళ్లీ ప్రయత్నించండి', 'Try again')}</button>
        </div>
      ) : null}

      {!loading && !error && !items.length ? (
        <div className="m-empty">
          <p className="font-bold">{t('ఈ ప్రాంతంలో వార్తలు లేవు', 'No stories from this area yet')}</p>
          <p className="mt-1 text-sm text-muted">{appliedArea ? t('ఏరియా పదం తగ్గించి చూడండి లేదా జిల్లా మార్చండి.', 'Try a shorter area term or a different district.') : t('వేరే జిల్లా ఎంచుకోండి.', 'Try another district.')}</p>
          {(district || appliedArea) ? <button type="button" className="m-btn mt-4" onClick={() => { chooseDistrict(''); setArea(''); setAppliedArea(''); updatePrefs({ area: '' }); }}>{t('జిల్లా మార్చండి', 'Change district')}</button> : null}
        </div>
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
                    {article.district ? <span>· {article.district.name}</span> : null}
                    <span className="ml-auto">{timeAgo(article.publishedAt)}</span>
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
