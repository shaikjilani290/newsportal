'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { DarkTable, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { StatusBadge } from '@/components/admin/ui';

interface SubRow {
  id: string; tenantId: string; tenantName: string; tenantSlug: string; tenantStatus: string; tenantDomain: string | null;
  planCode: string; interval: string; provider: string; status: string; amount: number; discountAmount: number; couponCode: string | null;
  autoRenew: boolean; trialEndsAt: string | null; currentPeriodStart: string | null; currentPeriodEnd: string | null; graceEndsAt: string | null; suspendedAt: string | null; createdAt: string;
}
const money = (paise: number) => '₹' + Math.round(Number(paise ?? 0) / 100).toLocaleString('en-IN');
const date = (value: string | null) => value ? new Date(value).toLocaleDateString('en-IN') : '—';
const btn = 'rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40';

export default function SuperadminSubscriptionsPage() {
  const [items, setItems] = useState<SubRow[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    try { setItems(await api<SubRow[]>('/superadmin/subscriptions' + (status ? '?status=' + status : ''))); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load subscriptions'); }
  }, [status]);
  useEffect(() => { load(); }, [load]);
  async function renew(row: SubRow) {
    if (!window.confirm('Renew ' + row.tenantName + '\'s ' + row.planCode + ' subscription for the next ' + row.interval + ' period? A paid invoice is created.')) return;
    setBusy(row.id); setError(''); setNotice('');
    try { await api('/superadmin/subscriptions/' + row.id + '/renew', { method: 'POST', body: JSON.stringify({ markPaid: true }) }); setNotice('Subscription renewed.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Renewal failed'); } finally { setBusy(''); }
  }
  async function cancel(row: SubRow) {
    if (!window.confirm('Cancel ' + row.tenantName + '\'s subscription? Data is not deleted; the tenant keeps access until the period ends.')) return;
    setBusy(row.id); setError(''); setNotice('');
    try { await api('/superadmin/subscriptions/' + row.id + '/cancel', { method: 'POST', body: '{}' }); setNotice('Subscription cancelled.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Cancellation failed'); } finally { setBusy(''); }
  }
  return (
    <div>
      <PageTitle title="Subscriptions" subtitle="Plan upgrades, downgrades, trials, renewals, grace periods and suspension. Expired tenants are never deleted automatically." />
      <Notice error={error} notice={notice} />
      <Panel>
        <div className="mb-3 flex flex-wrap gap-2"><select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm"><option value="">All statuses</option><option value="trialing">Trialing</option><option value="active">Active</option><option value="past_due">Past due</option><option value="suspended">Suspended</option><option value="cancelled">Cancelled</option></select><span className="self-center text-xs text-white/40">{items.length} subscriptions</span></div>
        <DarkTable head={['Tenant', 'Plan', 'Interval', 'Amount', 'Period', 'Grace ends', 'Status', 'Actions']} empty={!items.length}>
          {items.map((row) => <tr key={row.id} className="align-top hover:bg-white/[0.02]">
            <td className="py-3 pr-3"><p className="font-bold">{row.tenantName}</p><p className="text-[11px] text-white/40">/{row.tenantSlug} · {row.tenantDomain ?? 'no domain'}</p></td>
            <td className="px-3 py-3 text-xs"><span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase">{row.planCode}</span>{row.couponCode ? <p className="mt-1 text-[10px] text-emerald-300">coupon {row.couponCode} (−{money(row.discountAmount)})</p> : null}</td>
            <td className="px-3 py-3 text-xs capitalize">{row.interval}{row.autoRenew ? <p className="text-[10px] text-white/35">auto-renew</p> : null}</td>
            <td className="px-3 py-3 text-xs font-semibold">{money(row.amount)}<p className="font-normal text-white/35">{row.provider}</p></td>
            <td className="px-3 py-3 text-xs">{date(row.currentPeriodStart)} → {date(row.currentPeriodEnd)}{row.trialEndsAt ? <p className="text-[10px] text-amber-300">trial ends {date(row.trialEndsAt)}</p> : null}</td>
            <td className="px-3 py-3 text-xs">{date(row.graceEndsAt)}{row.suspendedAt ? <p className="text-[10px] text-red-300">suspended {date(row.suspendedAt)}</p> : null}</td>
            <td className="px-3 py-3"><StatusBadge status={row.status} /></td>
            <td className="px-3 py-3"><div className="flex flex-wrap justify-end gap-1">
              {row.status !== 'cancelled' ? <button disabled={busy === row.id} onClick={() => renew(row)} className={btn + ' text-emerald-300'}>Renew</button> : null}
              {row.status !== 'cancelled' ? <button disabled={busy === row.id} onClick={() => cancel(row)} className={btn + ' text-amber-300'}>Cancel</button> : null}
            </div></td>
          </tr>)}
        </DarkTable>
      </Panel>
    </div>
  );
}
