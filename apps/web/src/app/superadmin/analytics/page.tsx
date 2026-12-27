'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Metric, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { Spinner } from '@/components/admin/ui';

interface Analytics {
  range: number;
  series: Array<{ date: string; views: number; visitors: number }>;
  tenants: Array<{ id: string; name: string; slug: string; views: number; visitors: number }>;
  topArticles: Array<{ tenantId: string; articleId: string; views: number; titleTe: string; tenantName: string }>;
  totals: { views: number; visitors: number; tenants: number };
}

export default function SuperadminAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { setError(''); api<Analytics>('/superadmin/analytics?days=' + days).then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Could not load analytics')); }, [days]);
  if (!data) return error ? <Notice error={error} /> : <Spinner label="Loading platform analytics..." />;
  const width = 720; const height = 200; const pad = 8; const max = Math.max(1, ...data.series.map((p) => p.views));
  const stepX = data.series.length > 1 ? (width - pad * 2) / (data.series.length - 1) : 0;
  const points = data.series.map((p, i) => (pad + i * stepX).toFixed(1) + ',' + (height - pad - (p.views / max) * (height - pad * 2)).toFixed(1));
  return (
    <div>
      <PageTitle title="Platform analytics" subtitle="Aggregated readership across every tenant newspaper." actions={<div className="flex rounded border border-white/15 bg-[#151922] p-0.5">{[7, 30, 90].map((value) => <button key={value} onClick={() => setDays(value)} className={'rounded px-3 py-1.5 text-xs font-semibold ' + (days === value ? 'bg-emerald-500 text-[#07120c]' : 'text-white/60')}>{value} days</button>)}</div>} />
      <Notice error={error} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Total views" value={data.totals.views.toLocaleString('en-IN')} tone="good" />
        <Metric label="Unique readers" value={data.totals.visitors.toLocaleString('en-IN')} />
        <Metric label="Active newspapers in period" value={data.totals.tenants} />
      </div>
      <Panel title="Daily views" className="mt-4">
        <svg viewBox={'0 0 ' + width + ' ' + height} className="h-52 w-full" role="img" aria-label="Platform daily views chart">
          {[0.25, 0.5, 0.75].map((r) => <line key={r} x1={0} x2={width} y1={height * r} y2={height * r} stroke="currentColor" className="text-white/10" strokeDasharray="4 6" />)}
          <polyline points={points.join(' ')} fill="none" stroke="#34d399" strokeWidth={2.5} strokeLinejoin="round" />
        </svg>
        <div className="flex justify-between text-[10px] text-white/40"><span>{data.series[0]?.date}</span><span>Peak {max.toLocaleString('en-IN')}</span><span>{data.series[data.series.length - 1]?.date}</span></div>
      </Panel>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Views by tenant">
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-[10px] uppercase text-white/40"><tr><th className="py-2">Tenant</th><th className="py-2 text-right">Views</th><th className="py-2 text-right">Readers</th></tr></thead><tbody className="divide-y divide-white/10">{data.tenants.map((row) => <tr key={row.id}><td className="py-2">{row.name}<p className="text-[10px] text-white/35">/{row.slug}</p></td><td className="py-2 text-right font-bold">{row.views.toLocaleString('en-IN')}</td><td className="py-2 text-right text-white/60">{row.visitors.toLocaleString('en-IN')}</td></tr>)}{!data.tenants.length ? <tr><td colSpan={3} className="py-6 text-center text-xs text-white/40">No tenants yet.</td></tr> : null}</tbody></table></div>
        </Panel>
        <Panel title="Top articles">
          <ol className="divide-y divide-white/10 text-sm">{data.topArticles.map((row, index) => <li key={row.tenantId + row.articleId} className="flex items-center gap-3 py-2"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10 text-[10px] font-black">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate font-medium">{row.titleTe}</p><p className="text-[10px] text-white/35">{row.tenantName}</p></div><span className="text-xs font-bold text-white/60">{row.views.toLocaleString('en-IN')}</span></li>)}{!data.topArticles.length ? <li className="py-6 text-center text-xs text-white/40">No article views in this period.</li> : null}</ol>
        </Panel>
      </div>
    </div>
  );
}
