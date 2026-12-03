'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Button, Card, ErrorBox, PageHeader, Spinner, StatusBadge } from '@/components/admin/ui';

interface Sub { id: string; readerName: string; readerEmail: string | null; status: string; amount: number; startsAt: string; endsAt: string; createdAt: string }
interface Payment { id: string; readerName: string | null; amount: number; currency: string; status: string; provider: string; createdAt: string }
interface Payload { subscriptions: Sub[]; payments: Payment[]; stats: { active: number; total: number; revenue: number; captured: number } }
export default function SubscriptionsPage() {
  const [data, setData] = useState<Payload | null>(null); const [error, setError] = useState(''); const [tab, setTab] = useState<'subs' | 'payments'>('subs');
  async function load() { try { setData(await api<Payload>('/admin/subscriptions')); } catch (e) { setError(e instanceof Error ? e.message : 'లోడ్ విఫలమైంది'); } }
  useEffect(() => { load(); }, []);
  async function cancel(id: string) { if (!window.confirm('సబ్‌స్క్రిప్షన్ రద్దు చేయాలా?')) return; try { await api('/admin/subscriptions/' + id + '/cancel', { method: 'POST' }); load(); } catch (e) { setError(e instanceof Error ? e.message : 'విఫలమైంది'); } }
  if (!data) return <Spinner />;
  return (
    <div>
      <PageHeader title="సబ్‌స్క్రిప్షన్లు, చెల్లింపులు" subtitle="పాఠకుల ప్రీమియం సభ్యత్వాలు." />
      {error ? <ErrorBox message={error} /> : null}
      <div className="mb-5 grid gap-3 sm:grid-cols-4">{([['యాక్టివ్', data.stats.active],['మొత్తం', data.stats.total],['ఆదాయం', '₹' + data.stats.revenue.toLocaleString('te-IN')],['చెల్లింపులు', data.stats.captured]] as const).map(([label, value]) => <Card key={label} className="p-4"><p className="text-xs text-muted">{label}</p><p className="mt-1 text-2xl font-black">{value}</p></Card>)}</div>
      <div className="mb-4 flex gap-1 border-b border-line"><button onClick={() => setTab('subs')} className={'border-b-2 px-4 py-2 text-sm font-bold ' + (tab === 'subs' ? 'border-brand text-brand' : 'border-transparent text-muted')}>సబ్‌స్క్రిప్షన్లు</button><button onClick={() => setTab('payments')} className={'border-b-2 px-4 py-2 text-sm font-bold ' + (tab === 'payments' ? 'border-brand text-brand' : 'border-transparent text-muted')}>చెల్లింపులు</button></div>
      {tab === 'subs' ? <Card className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-[#faf7f0] text-[11px] uppercase text-muted"><tr><th className="p-3">పాఠకుడు</th><th className="p-3">మొత్తం</th><th className="p-3">ప్రారంభం</th><th className="p-3">ముగింపు</th><th className="p-3">స్థితి</th><th className="p-3" /></tr></thead><tbody className="divide-y divide-line">{data.subscriptions.map((s) => <tr key={s.id}><td className="p-3"><p className="font-semibold">{s.readerName}</p><p className="text-[11px] text-muted">{s.readerEmail}</p></td><td className="p-3">₹{s.amount.toLocaleString('te-IN')}</td><td className="p-3 text-xs text-muted">{new Date(s.startsAt).toLocaleDateString('te-IN')}</td><td className="p-3 text-xs text-muted">{new Date(s.endsAt).toLocaleDateString('te-IN')}</td><td className="p-3"><StatusBadge status={s.status} /></td><td className="p-3 text-right">{s.status === 'active' ? <Button variant="danger" onClick={() => cancel(s.id)}>రద్దు</Button> : null}</td></tr>)}</tbody></table>{!data.subscriptions.length ? <p className="p-8 text-center text-sm text-muted">సబ్‌స్క్రిప్షన్లు లేవు.</p> : null}</Card> : <Card className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="bg-[#faf7f0] text-[11px] uppercase text-muted"><tr><th className="p-3">పాఠకుడు</th><th className="p-3">మొత్తం</th><th className="p-3">ప్రొవైడర్</th><th className="p-3">స్థితి</th><th className="p-3">తేదీ</th></tr></thead><tbody className="divide-y divide-line">{data.payments.map((p) => <tr key={p.id}><td className="p-3">{p.readerName ?? '—'}</td><td className="p-3">₹{p.amount.toLocaleString('te-IN')}</td><td className="p-3 text-xs text-muted">{p.provider}</td><td className="p-3"><StatusBadge status={p.status} /></td><td className="p-3 text-xs text-muted">{new Date(p.createdAt).toLocaleDateString('te-IN')}</td></tr>)}</tbody></table>{!data.payments.length ? <p className="p-8 text-center text-sm text-muted">చెల్లింపులు లేవు.</p> : null}</Card>}
    </div>
  );
}
