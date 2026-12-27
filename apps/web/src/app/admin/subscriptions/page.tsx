'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Button, Card, ErrorBox, PageHeader, Spinner, StatusBadge } from '@/components/admin/ui';
import { useI18n } from '@/components/admin/i18n-provider';

interface Sub { id: string; readerName: string; readerEmail: string | null; status: string; amount: number; startsAt: string; endsAt: string; createdAt: string }
interface Payment { id: string; readerName: string | null; amount: number; currency: string; status: string; provider: string; createdAt: string }
interface Payload { subscriptions: Sub[]; payments: Payment[]; stats: { active: number; total: number; revenue: number; captured: number } }
export default function SubscriptionsPage() {
  const { t, n, d, money } = useI18n();
  const [data, setData] = useState<Payload | null>(null); const [error, setError] = useState(''); const [tab, setTab] = useState<'subs' | 'payments'>('subs');
  const load = useCallback(async () => { try { setData(await api<Payload>('/admin/subscriptions')); } catch (e) { setError(e instanceof Error ? e.message : t('common.loadFailed')); } }, [t]);
  useEffect(() => { load(); }, []);
  async function cancel(id: string) { if (!window.confirm(t('subs.cancelConfirm'))) return; try { await api('/admin/subscriptions/' + id + '/cancel', { method: 'POST' }); load(); } catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); } }
  if (!data) return <Spinner />;
  const stats = [
    { label: t('subs.active'), value: n(data.stats.active) },
    { label: t('subs.total'), value: n(data.stats.total) },
    { label: t('subs.revenue'), value: money(data.stats.revenue) },
    { label: t('subs.payments'), value: n(data.stats.captured) },
  ];
  return (
    <div>
      <PageHeader title={t('subs.title')} subtitle={t('subs.subtitle')} />
      {error ? <ErrorBox message={error} /> : null}
      <div className="mb-5 grid gap-3 sm:grid-cols-4">{stats.map((item) => <Card key={item.label} className="p-4"><p className="text-xs text-muted">{item.label}</p><p className="mt-1 text-2xl font-black">{item.value}</p></Card>)}</div>
      <div className="mb-4 flex gap-1 border-b border-line"><button onClick={() => setTab('subs')} className={'border-b-2 px-4 py-2 text-sm font-bold ' + (tab === 'subs' ? 'border-brand text-brand' : 'border-transparent text-muted')}>{t('subs.subscriptions')}</button><button onClick={() => setTab('payments')} className={'border-b-2 px-4 py-2 text-sm font-bold ' + (tab === 'payments' ? 'border-brand text-brand' : 'border-transparent text-muted')}>{t('subs.payments')}</button></div>
      {tab === 'subs' ? <Card className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-[#faf7f0] text-[11px] uppercase text-muted"><tr><th className="p-3">{t('subs.reader')}</th><th className="p-3">{t('subs.amount')}</th><th className="p-3">{t('subs.start')}</th><th className="p-3">{t('subs.end')}</th><th className="p-3">{t('subs.status')}</th><th className="p-3" /></tr></thead><tbody className="divide-y divide-line">{data.subscriptions.map((s) => <tr key={s.id}><td className="p-3"><p className="font-semibold">{s.readerName}</p><p className="text-[11px] text-muted">{s.readerEmail}</p></td><td className="p-3">{money(s.amount)}</td><td className="p-3 text-xs text-muted">{d(s.startsAt)}</td><td className="p-3 text-xs text-muted">{d(s.endsAt)}</td><td className="p-3"><StatusBadge status={s.status} /></td><td className="p-3 text-right">{s.status === 'active' ? <Button variant="danger" onClick={() => cancel(s.id)}>{t('subs.cancel')}</Button> : null}</td></tr>)}</tbody></table>{!data.subscriptions.length ? <p className="p-8 text-center text-sm text-muted">{t('subs.noSubs')}</p> : null}</Card> : <Card className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="bg-[#faf7f0] text-[11px] uppercase text-muted"><tr><th className="p-3">{t('subs.readerName')}</th><th className="p-3">{t('subs.amount')}</th><th className="p-3">{t('common.provider')}</th><th className="p-3">{t('common.status')}</th><th className="p-3">{t('subs.date')}</th></tr></thead><tbody className="divide-y divide-line">{data.payments.map((p) => <tr key={p.id}><td className="p-3">{p.readerName ?? '—'}</td><td className="p-3">{money(p.amount)}</td><td className="p-3 text-xs text-muted">{p.provider}</td><td className="p-3"><StatusBadge status={p.status} /></td><td className="p-3 text-xs text-muted">{d(p.createdAt)}</td></tr>)}</tbody></table>{!data.payments.length ? <p className="p-8 text-center text-sm text-muted">{t('subs.noPayments')}</p> : null}</Card>}
    </div>
  );
}
