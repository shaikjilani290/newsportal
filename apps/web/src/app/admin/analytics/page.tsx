'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, Eye, Files, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { api } from '@/lib/client-api';
import { Card, PageHeader, Spinner } from '@/components/admin/ui';
import { useI18n } from '@/components/admin/i18n-provider';
import { cn } from '@/lib/utils';

interface Overview {
  range: number;
  totals: { views: number; previousViews: number; changePercent: number | null; visitors: number; publishedArticles: number };
  series: Array<{ date: string; views: number; visitors: number }>;
  topArticles: Array<{ articleId: string; views: number; titleTe: string; slug: string | null; isPremium: boolean }>;
}
interface Realtime { windowMinutes: number; views: number; articles: Array<{ articleId: string; titleTe: string; views: number }> }

const ranges = [7, 30, 90];

/** Minimal dependency-free SVG line chart with an area fill. */
function TrendChart({ series, maxLabel, ariaLabel }: { series: Overview['series']; maxLabel: string; ariaLabel: string }) {
  const { n } = useI18n();
  const width = 720;
  const height = 220;
  const pad = 8;
  const max = Math.max(1, ...series.map((point) => point.views));
  const stepX = series.length > 1 ? (width - pad * 2) / (series.length - 1) : 0;
  const points = series.map((point, index) => {
    const x = pad + index * stepX;
    const y = height - pad - (point.views / max) * (height - pad * 2);
    return x.toFixed(1) + ',' + y.toFixed(1);
  });
  const area = pad + ',' + (height - pad) + ' ' + points.join(' ') + ' ' + (pad + (series.length - 1) * stepX).toFixed(1) + ',' + (height - pad);
  return (
    <div className="mt-4">
      <svg viewBox={'0 0 ' + width + ' ' + height} className="h-52 w-full" role="img" aria-label={ariaLabel}>
        {[0.25, 0.5, 0.75].map((ratio) => <line key={ratio} x1={0} x2={width} y1={height * ratio} y2={height * ratio} stroke="currentColor" className="text-line" strokeDasharray="4 6" />)}
        <polygon points={area} fill="currentColor" className="text-brand/10" />
        <polyline points={points.join(' ')} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinejoin="round" className="text-brand" />
      </svg>
      <div className="mt-1 flex justify-between text-[10px] text-muted">
        <span>{series[0]?.date}</span>
        <span>{maxLabel} {n(max)}</span>
        <span>{series[series.length - 1]?.date}</span>
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  const { t, n } = useI18n();
  const [range, setRange] = useState(30);
  const [data, setData] = useState<Overview | null>(null);
  const [realtime, setRealtime] = useState<Realtime | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setError('');
    api<Overview>('/admin/analytics/overview?days=' + range).then(setData).catch((e) => setError(e.message));
    api<Realtime>('/admin/analytics/realtime?minutes=30').then(setRealtime).catch(() => undefined);
  }, [range]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      api<Realtime>('/admin/analytics/realtime?minutes=30').then(setRealtime).catch(() => undefined);
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);
  const change = data?.totals.changePercent;
  const positive = change === null || change === undefined ? true : change >= 0;
  const Trend = positive ? TrendingUp : TrendingDown;
  return (
    <div>
      <PageHeader
        title={t('analytics.title')}
        subtitle={t('analytics.subtitle')}
        actions={<div className="flex rounded border border-line bg-white p-0.5">{ranges.map((value) => <button key={value} onClick={() => setRange(value)} className={cn('rounded px-3 py-1.5 text-xs font-semibold', range === value ? 'bg-brand text-white' : 'text-muted hover:text-ink')}>{t('analytics.range', { days: value })}</button>)}</div>}
      />
      {error ? <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div> : null}
      {!data ? <Spinner /> : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: t('analytics.totalViews'), value: n(data.totals.views), icon: Eye },
              { label: t('analytics.uniqueReaders'), value: n(data.totals.visitors), icon: Users },
              { label: t('analytics.publishedArticles'), value: n(data.totals.publishedArticles), icon: Files },
              { label: t('analytics.change'), value: change === null || change === undefined ? '—' : (positive ? '+' : '') + change + '%', icon: Trend },
            ].map((metric) => (
              <Card key={metric.label} className="p-4">
                <metric.icon size={17} className="text-muted" />
                <p className="mt-2 text-2xl font-black">{metric.value}</p>
                <p className="text-[11px] text-muted">{metric.label}</p>
              </Card>
            ))}
          </div>
          <Card className="p-4">
            <div className="flex items-center justify-between"><h2 className="font-black">{t('analytics.dailyViews')}</h2><span className="text-[11px] text-muted">{t('analytics.lastDays', { days: data.range })}</span></div>
            <TrendChart series={data.series} maxLabel={t('analytics.max')} ariaLabel={t('analytics.dailyViewsAlt')} />
          </Card>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <div className="border-b border-line p-4"><h2 className="font-black">{t('analytics.topArticles')}</h2></div>
              <ol className="divide-y divide-line">
                {data.topArticles.map((article, index) => (
                  <li key={article.articleId} className="flex items-center gap-3 p-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-neutral-100 text-xs font-black">{index + 1}</span>
                    <Link href={'/admin/articles/' + article.articleId} className="min-w-0 flex-1 truncate text-sm font-semibold hover:text-brand">{article.titleTe}</Link>
                    <span className="shrink-0 text-xs font-bold text-muted">{n(article.views)}</span>
                  </li>
                ))}
                {!data.topArticles.length ? <li className="p-6 text-sm text-muted">{t('analytics.noViews')}</li> : null}
              </ol>
            </Card>
            <Card>
              <div className="flex items-center justify-between border-b border-line p-4"><h2 className="font-black">{t('analytics.realtime')}</h2><span className="flex items-center gap-1 text-[11px] font-semibold text-green-700"><Activity size={13} /> {t('analytics.last30Min')}</span></div>
              <div className="border-b border-line px-4 py-3"><p className="text-3xl font-black">{realtime ? n(realtime.views) : '—'}</p><p className="text-[11px] text-muted">{t('analytics.views')}</p></div>
              <ul className="divide-y divide-line">
                {(realtime?.articles ?? []).map((article) => (
                  <li key={article.articleId} className="flex items-center justify-between gap-3 p-3 text-sm"><span className="truncate">{article.titleTe}</span><span className="text-xs font-bold text-muted">{n(article.views)}</span></li>
                ))}
                {realtime && !realtime.articles.length ? <li className="p-6 text-sm text-muted">{t('analytics.noRealtime')}</li> : null}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
