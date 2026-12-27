'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { DarkTable, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { StatusBadge } from '@/components/admin/ui';

interface InvoiceRow {
  id: string; tenantId: string; tenantName: string; tenantSlug: string; subscriptionId: string | null; number: string; interval: string;
  status: string; amount: number; discountAmount: number; gstAmount: number; totalAmount: number; currency: string;
  periodStart: string; periodEnd: string; dueAt: string | null; paidAt: string | null; createdAt: string;
}
const money = (paise: number) => '₹' + Math.round(Number(paise ?? 0) / 100).toLocaleString('en-IN');
const date = (value: string | null) => value ? new Date(value).toLocaleDateString('en-IN') : '—';
const btn = 'rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40';

export default function SuperadminInvoicesPage() {
  const [items, setItems] = useState<InvoiceRow[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    try { setItems(await api<InvoiceRow[]>('/superadmin/invoices' + (status ? '?status=' + status : ''))); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load invoices'); }
  }, [status]);
  useEffect(() => { load(); }, [load]);
  async function pay(row: InvoiceRow) {
    if (!window.confirm('Mark invoice ' + row.number + ' as paid and reactivate the subscription if it was past due?')) return;
    setBusy(row.id); setError(''); setNotice('');
    try { await api('/superadmin/invoices/' + row.id + '/pay', { method: 'POST', body: '{}' }); setNotice('Invoice marked as paid.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not mark the invoice paid'); } finally { setBusy(''); }
  }
  const totals = items.reduce((acc, row) => { acc.total += row.totalAmount; if (row.status === 'paid') acc.paid += row.totalAmount; else acc.due += row.totalAmount; return acc; }, { total: 0, paid: 0, due: 0 });
  return (
    <div>
      <PageTitle title="Invoices" subtitle="Platform invoices for subscriptions, renewals, domain registration and extra storage." />
      <Notice error={error} notice={notice} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-white/10 bg-[#151922] p-4"><p className="text-[11px] uppercase text-white/40">Invoiced</p><p className="mt-1 text-2xl font-black">{money(totals.total)}</p></div>
        <div className="rounded-lg border border-white/10 bg-[#151922] p-4"><p className="text-[11px] uppercase text-white/40">Collected</p><p className="mt-1 text-2xl font-black text-emerald-400">{money(totals.paid)}</p></div>
        <div className="rounded-lg border border-white/10 bg-[#151922] p-4"><p className="text-[11px] uppercase text-white/40">Outstanding</p><p className="mt-1 text-2xl font-black text-amber-400">{money(totals.due)}</p></div>
      </div>
      <Panel>
        <div className="mb-3"><select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm"><option value="">All statuses</option><option value="issued">Issued</option><option value="paid">Paid</option><option value="void">Void</option><option value="overdue">Overdue</option></select></div>
        <DarkTable head={['Invoice', 'Tenant', 'Period', 'Amount', 'Discount', 'GST', 'Total', 'Status', 'Actions']} empty={!items.length}>
          {items.map((row) => <tr key={row.id} className="hover:bg-white/[0.02]">
            <td className="py-3 pr-3"><p className="font-mono font-bold">{row.number}</p><p className="text-[10px] capitalize text-white/35">{row.interval} · issued {date(row.createdAt)}</p></td>
            <td className="px-3 py-3 text-xs">{row.tenantName}<p className="text-white/35">/{row.tenantSlug}</p></td>
            <td className="px-3 py-3 text-xs">{date(row.periodStart)} → {date(row.periodEnd)}{row.dueAt ? <p className="text-[10px] text-amber-300">due {date(row.dueAt)}</p> : null}</td>
            <td className="px-3 py-3 text-xs">{money(row.amount)}</td>
            <td className="px-3 py-3 text-xs">{row.discountAmount ? '−' + money(row.discountAmount) : '—'}</td>
            <td className="px-3 py-3 text-xs">{money(row.gstAmount)}</td>
            <td className="px-3 py-3 text-xs font-bold">{money(row.totalAmount)}</td>
            <td className="px-3 py-3"><StatusBadge status={row.status} />{row.paidAt ? <p className="mt-1 text-[10px] text-white/35">{date(row.paidAt)}</p> : null}</td>
            <td className="px-3 py-3 text-right">{row.status !== 'paid' && row.status !== 'void' ? <button disabled={busy === row.id} onClick={() => pay(row)} className={btn + ' text-emerald-300'}>Mark paid</button> : null}</td>
          </tr>)}
        </DarkTable>
      </Panel>
    </div>
  );
}
