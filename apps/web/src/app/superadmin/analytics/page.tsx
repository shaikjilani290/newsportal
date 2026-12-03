'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/client-api';
import { Panel } from '@/components/superadmin/superadmin-shell';
import { Spinner, ErrorBox } from '@/components/admin/ui';
import { cn } from '@/lib/utils';

interface Analytics {
  range: number;
  totals: { views: number; visitors: number; tenants: number };
  series: Array<{ date: string; views: number; visitors: number }>;
  tenants: Array<{ id: string; name: string; slug: string; views: number; visitors: number }>;
  topArticles: Array<{ tenantId: string; articleId: string; titleTe: string; tenantName: string; views: number }>;
}

const ranges = [7, 30, 90];

export default function PlatformAnalytics() {
  const [range, setRange] = useState(30);
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setData(null);
    api<Analytics>('/superadmin/analytics?days=' + range).then(setData).catch((e) => setError(e instanceof Error ? e.message : 'లోడ్ విఫలమైంది'));
  }, [range]);
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-[11px] uppercase tracking-[0.18em] text-emerald-400">ప్లాట్‌ఫారమ్ విశ్లేషణలు</p><h1 className="mt-1 text-2xl font-black md:text-3xl">పాఠకుల కదలిక</h1><p className="mt-1 text-sm text-white/50">అన్ని ప్రచురణల వ్యూలు, ప్రత్యేక పాఠకులు ఒకే చోట.</p></div>
        <div className="flex rounded border border-white/10 bg-white/5 p-0.5">{ranges.map((value) => <button key={value} onClick={() => setRange(value)} className={cn('rounded px-3 py-1.5 text-xs font-semibold', range === value ? 'bg-emerald-500 text-[#0b1a12]' : 'text-white/60 hover:text-white')}>{value} రోజులు</button>)}</div>
      </div>
      {error ? <ErrorBox message={error} /> : null}
      {!data ? <Spinner label="విశ్లేషణలు లోడ్ అవుతున్నాయి..." /> : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Panel className="p-4"><p className="text-[11px] text-white/50">మొత్తం వ్యూలు</p><p className="mt-1 text-3xl font-black">{data.totals.views.toLocaleString('te-IN')}</p></Panel>
            <Panel className="p-4"><p className="text-[11px] text-white/50">ప్రత్యేక పాఠకులు</p><p className="mt-1 text-3xl font-black">{data.totals.visitors.toLocaleString('te-IN')}</p></Panel>
            <Panel className="p-4"><p className="text-[11px] text-white/50">వ్యూలు ఉన్న ప్రచురణలు</p><p className="mt-1 text-3xl font-black">{data.tenants.filter((tenant) => tenant.views > 0).length} / {data.tenants.length}</p></Panel>
          </div>
          <Panel className="p-4">
            <h2 className="font-bold">రోజువారీ వ్యూలు</h2>
            <div className="mt-4 flex h-40 items-end gap-1">
              {data.series.map((point) => {
                const max = Math.max(1, ...data.series.map((item) => item.views));
                return <div key={point.date} title={point.date + ': ' + point.views} className="flex-1 rounded-t bg-emerald-500/60" style={{ height: Math.max(2, (point.views / max) * 100) + '%' }} />;
              })}
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-white/40"><span>{data.series[0]?.date}</span><span>{data.series[data.series.length - 1]?.date}</span></div>
          </Panel>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel>
              <div className="border-b border-white/10 p-4"><h2 className="font-bold">ప్రచురణల ర్యాంకింగ్</h2></div>
              <ul className="divide-y divide-white/5">{data.tenants.map((tenant, index) => <li key={tenant.id} className="flex items-center gap-3 p-3 text-sm"><span className="w-4 text-xs text-white/40">{index + 1}</span><Link href={'/superadmin/tenants?q=' + encodeURIComponent(tenant.slug)} className="min-w-0 flex-1 truncate hover:text-emerald-300">{tenant.name}</Link><span className="text-xs text-white/40">{tenant.visitors.toLocaleString('te-IN')} మంది</span><span className="w-16 text-right font-bold">{tenant.views.toLocaleString('te-IN')}</span></li>)}</ul>
            </Panel>
            <Panel>
              <div className="border-b border-white/10 p-4"><h2 className="font-bold">అత్యధికంగా చదివిన వార్తలు</h2></div>
              <ul className="divide-y divide-white/5">{data.topArticles.map((article, index) => <li key={article.articleId} className="flex items-center gap-3 p-3 text-sm"><span className="w-4 text-xs text-white/40">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate">{article.titleTe}</p><p className="text-[10px] text-white/40">{article.tenantName}</p></div><span className="font-bold">{article.views.toLocaleString('te-IN')}</span></li>)}</ul>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
