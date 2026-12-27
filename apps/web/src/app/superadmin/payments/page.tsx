'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { DarkTable, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { StatusBadge } from '@/components/admin/ui';

interface PaymentRow {
  id: string; tenantId: string; tenantName: string; tenantSlug: string; invoiceId: string | null; invoiceNumber: string | null;
  subscriptionId: string | null; provider: string; providerPaymentId: string | null; amount: number; currency: string; status: string; createdAt: string;
}
const money = (paise: number) => '₹' + Math.round(Number(paise ?? 0) / 100).toLocaleString('en-IN');

export default function SuperadminPaymentsPage() {
  const [items, setItems] = useState<PaymentRow[]>([]);
  const [error, setError] = useState('');
  useEffect(() => { api<PaymentRow[]>('/superadmin/payments').then(setItems).catch((e) => setError(e instanceof Error ? e.message : 'Could not load payments')); }, []);
  const captured = items.filter((p) => p.status === 'captured').reduce((sum, p) => sum + p.amount, 0);
  return (
    <div>
      <PageTitle title="Payment history" subtitle="Every subscription payment recorded against platform invoices, with provider reference and status." />
      <Notice error={error} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-white/10 bg-[#151922] p-4"><p className="text-[11px] uppercase text-white/40">Payments</p><p className="mt-1 text-2xl font-black">{items.length}</p></div>
        <div className="rounded-lg border border-white/10 bg-[#151922] p-4"><p className="text-[11px] uppercase text-white/40">Captured</p><p className="mt-1 text-2xl font-black text-emerald-400">{money(captured)}</p></div>
        <div className="rounded-lg border border-white/10 bg-[#151922] p-4"><p className="text-[11px] uppercase text-white/40">Latest payment</p><p className="mt-1 text-sm font-bold">{items[0] ? items[0].tenantName + ' · ' + money(items[0].amount) : '—'}</p></div>
      </div>
      <Panel>
        <DarkTable head={['Date', 'Tenant', 'Invoice', 'Provider', 'Reference', 'Amount', 'Status']} empty={!items.length}>
          {items.map((p) => <tr key={p.id} className="hover:bg-white/[0.02]">
            <td className="py-3 pr-3 text-xs text-white/60">{new Date(p.createdAt).toLocaleString('en-IN')}</td>
            <td className="px-3 py-3 text-xs"><p className="font-bold text-white">{p.tenantName}</p><p className="text-white/35">/{p.tenantSlug}</p></td>
            <td className="px-3 py-3 font-mono text-xs">{p.invoiceNumber ?? '—'}</td>
            <td className="px-3 py-3 text-xs capitalize">{p.provider}</td>
            <td className="max-w-[200px] truncate px-3 py-3 font-mono text-[10px] text-white/40">{p.providerPaymentId ?? '—'}</td>
            <td className="px-3 py-3 text-xs font-bold">{money(p.amount)}</td>
            <td className="px-3 py-3"><StatusBadge status={p.status} /></td>
          </tr>)}
        </DarkTable>
      </Panel>
    </div>
  );
}
