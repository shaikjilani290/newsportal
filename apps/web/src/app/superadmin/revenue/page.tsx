'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Metric, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { Spinner } from '@/components/admin/ui';

interface Revenue {
  mrr: number; arr: number; activeSubscriptions: number; trialSubscriptions: number; collected: number; paidInvoices: number;
  byPlan: Array<{ planCode: string; interval: string; subscriptions: number; amount: number }>;
  monthly: Array<{ month: string; collected: number; invoices: number }>;
}
const money = (paise: number) => '₹' + Math.round(Number(paise ?? 0) / 100).toLocaleString('en-IN');

export default function SuperadminRevenuePage() {
  const [data, setData] = useState<Revenue | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<Revenue>('/superadmin/revenue').then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Could not load the revenue report')); }, []);
  if (!data) return error ? <Notice error={error} /> : <Spinner label="Loading revenue report..." />;
  const maxMonthly = Math.max(1, ...data.monthly.map((m) => m.collected));
  return (
    <div>
      <PageTitle title="Revenue report" subtitle="Recurring revenue, collected payments and plan mix from real subscription and payment data." />
      <Notice error={error} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Monthly recurring revenue" value={money(data.mrr)} hint="Normalised from active and past-due subscriptions" tone="good" />
        <Metric label="Annual recurring revenue" value={money(data.arr)} hint="Annualised run rate" tone="good" />
        <Metric label="Collected (all time)" value={money(data.collected)} hint={data.paidInvoices + ' paid invoices'} tone="good" />
        <Metric label="Active / trial subscriptions" value={data.activeSubscriptions + ' / ' + data.trialSubscriptions} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Collected by month">
          {data.monthly.length ? <div className="space-y-2">{data.monthly.map((m) => <div key={m.month}><div className="flex justify-between text-xs"><span className="text-white/60">{m.month} <span className="text-white/30">· {m.invoices} invoices</span></span><span className="font-bold">{money(m.collected)}</span></div><div className="mt-1 h-2 overflow-hidden rounded bg-white/10"><div className="h-full rounded bg-emerald-400" style={{ width: Math.max(2, Math.round((m.collected / maxMonthly) * 100)) + '%' }} /></div></div>)}</div> : <p className="text-xs text-white/40">No payments collected yet.</p>}
        </Panel>
        <Panel title="Revenue by plan">
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-[10px] uppercase text-white/40"><tr><th className="py-2">Plan</th><th className="py-2">Interval</th><th className="py-2">Subscriptions</th><th className="py-2 text-right">Subscription value</th></tr></thead><tbody className="divide-y divide-white/10">{data.byPlan.map((row) => <tr key={row.planCode + row.interval}><td className="py-2 font-semibold capitalize">{row.planCode}</td><td className="py-2 text-xs capitalize text-white/50">{row.interval}</td><td className="py-2">{row.subscriptions}</td><td className="py-2 text-right font-bold">{money(row.amount)}</td></tr>)}{!data.byPlan.length ? <tr><td colSpan={4} className="py-6 text-center text-xs text-white/40">No subscriptions yet.</td></tr> : null}</tbody></table></div>
        </Panel>
      </div>
    </div>
  );
}
