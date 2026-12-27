'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/client-api';
import { DarkTable, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { Modal, StatusBadge } from '@/components/admin/ui';
import { ExternalLink, Plus, RefreshCw, Search, UserCog } from 'lucide-react';

interface TenantRow {
  id: string; slug: string; name: string; status: string; planCode: string; planInterval: string; primaryDomain: string | null; url: string;
  users: number; articles: number; storageUsedBytes: number; trialEndsAt: string | null; createdAt: string;
  publicLanguage: string; dashboardLanguage: string;
  subscription: { id: string; status: string; interval: string; amount: number; currentPeriodEnd: string | null; graceEndsAt: string | null } | null;
  domains: number; sslActive: number; failedDomains: number;
}
interface TenantPayload { items: TenantRow[]; total: number; page: number; pageSize: number; totalPages: number }
interface PlanRow { code: string; name: string; priceMonthly: number; priceYearly: number }
const money = (paise: number) => '₹' + Math.round(Number(paise ?? 0) / 100).toLocaleString('en-IN');
const bytes = (value: number) => value > 1073741824 ? (value / 1073741824).toFixed(2) + ' GB' : value > 1048576 ? (value / 1048576).toFixed(1) + ' MB' : Math.round(value / 1024) + ' KB';
const btn = 'rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/10';
const field = 'w-full rounded border border-line px-3 py-2 text-sm';

export default function SuperadminTenantsPage() {
  const [data, setData] = useState<TenantPayload | null>(null);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  const [planFor, setPlanFor] = useState<TenantRow | null>(null);
  const [planCode, setPlanCode] = useState('starter'); const [interval, setIntervalValue] = useState('monthly'); const [startTrial, setStartTrial] = useState(false);
  const [storageFor, setStorageFor] = useState<TenantRow | null>(null); const [extraGb, setExtraGb] = useState(5);

  const load = useCallback(async () => {
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (q.trim()) query.set('q', q.trim());
      if (status) query.set('status', status);
      setData(await api<TenantPayload>('/superadmin/tenants?' + query.toString()));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load tenants'); }
  }, [page, q, status]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api<PlanRow[]>('/superadmin/plans').then(setPlans).catch(() => undefined); }, []);

  async function action(id: string, path: string, body: Record<string, unknown>, method: 'POST' | 'DELETE', confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(id); setError(''); setNotice('');
    try { await api(path, { method, body: JSON.stringify(body) }); setNotice('Action completed.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); } finally { setBusy(''); }
  }
  async function impersonate(tenant: TenantRow) {
    setBusy(tenant.id); setError('');
    try { const result = await api<{ url: string }>('/superadmin/tenants/' + tenant.id + '/impersonate', { method: 'POST', body: '{}' }); window.open(result.url, '_blank', 'noopener,noreferrer'); setNotice('Impersonation link opened in a new tab. It is valid for 2 minutes.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Impersonation failed'); } finally { setBusy(''); }
  }
  async function savePlan(event: React.FormEvent) {
    event.preventDefault(); if (!planFor) return; setBusy('plan'); setError('');
    try { await api('/superadmin/tenants/' + planFor.id + '/plan', { method: 'POST', body: JSON.stringify({ planCode, interval, startTrial, markPaid: !startTrial }) }); setPlanFor(null); setNotice('Plan changed and subscription updated.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not change the plan'); } finally { setBusy(''); }
  }
  async function saveStorage(event: React.FormEvent) {
    event.preventDefault(); if (!storageFor) return; setBusy('storage'); setError('');
    try { await api('/superadmin/tenants/' + storageFor.id + '/storage', { method: 'POST', body: JSON.stringify({ extraStorageGb: Number(extraGb) }) }); setStorageFor(null); setNotice('Extra storage updated.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not update storage'); } finally { setBusy(''); }
  }
  async function renew(tenant: TenantRow) {
    if (!window.confirm('Renew the subscription for ' + tenant.name + ' and create a paid invoice?')) return;
    setBusy(tenant.id); setError('');
    try { await api('/superadmin/tenants/' + tenant.id + '/subscription/renew', { method: 'POST', body: JSON.stringify({ markPaid: true }) }); setNotice('Subscription renewed and invoice paid.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Renewal failed'); } finally { setBusy(''); }
  }

  return (
    <div>
      <PageTitle title="Tenants" subtitle="Create, suspend, renew, change plan, add storage or impersonate tenant administrators." actions={<><Link href="/superadmin/onboarding" className="inline-flex items-center gap-2 rounded bg-emerald-500 px-4 py-2 text-sm font-bold text-[#07120c]"><Plus size={16} /> New tenant</Link><button onClick={() => load()} className={btn + ' p-2'} title="Refresh"><RefreshCw size={16} /></button></>} />
      <Notice error={error} notice={notice} />
      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <label className="flex min-w-56 flex-1 items-center gap-2 rounded border border-white/15 bg-[#0f1115] px-3 py-2"><Search size={15} className="text-white/40" /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Name, slug or domain" className="w-full bg-transparent text-sm outline-none placeholder:text-white/30" /></label>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm"><option value="">All statuses</option><option value="active">Active</option><option value="trial">Trial</option><option value="onboarding">Onboarding</option><option value="past_due">Past due</option><option value="suspended">Suspended</option></select>
          <span className="text-xs text-white/40">{data?.total ?? 0} tenants</span>
        </div>
        <DarkTable head={['Tenant', 'Plan / subscription', 'Domains / SSL', 'Staff / articles', 'Storage', 'Status', 'Actions']} empty={Boolean(data && !data.items.length)}>
          {data?.items.map((tenant) => <tr key={tenant.id} className="align-top hover:bg-white/[0.02]">
            <td className="max-w-[220px] py-3 pr-3"><p className="font-bold">{tenant.name}</p><p className="text-[11px] text-white/40">/{tenant.slug} · {tenant.primaryDomain ?? '—'}</p><p className="mt-0.5 text-[10px] text-white/30">web {tenant.publicLanguage} · dashboard {tenant.dashboardLanguage}</p></td>
            <td className="px-3 py-3 text-xs"><span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase">{tenant.planCode}</span> <span className="text-white/40">{tenant.planInterval}</span>{tenant.subscription ? <p className="mt-1 text-[11px] text-white/45">{tenant.subscription.status} · {money(tenant.subscription.amount)} · ends {tenant.subscription.currentPeriodEnd ? new Date(tenant.subscription.currentPeriodEnd).toLocaleDateString('en-IN') : '—'}</p> : <p className="mt-1 text-[11px] text-white/30">No subscription</p>}</td>
            <td className="px-3 py-3 text-xs">{tenant.domains} domains · {tenant.sslActive} SSL active{tenant.failedDomains ? <p className="text-red-300">{tenant.failedDomains} failed</p> : null}</td>
            <td className="px-3 py-3 text-xs">{tenant.users} staff · {tenant.articles} articles</td>
            <td className="px-3 py-3 text-xs">{bytes(tenant.storageUsedBytes)}</td>
            <td className="px-3 py-3"><StatusBadge status={tenant.status} /></td>
            <td className="px-3 py-3"><div className="flex flex-wrap justify-end gap-1">
              <a href={tenant.url} target="_blank" rel="noreferrer" className={btn} title="View site"><ExternalLink size={13} /></a>
              <button disabled={busy === tenant.id} onClick={() => impersonate(tenant)} className={btn} title="Sign in as tenant admin"><UserCog size={13} /></button>
              <button onClick={() => { setPlanFor(tenant); setPlanCode(tenant.planCode); setIntervalValue(tenant.planInterval || 'monthly'); setStartTrial(false); }} className={btn}>Plan</button>
              <button onClick={() => { setStorageFor(tenant); setExtraGb(5); }} className={btn}>Storage</button>
              {tenant.status === 'suspended' ? <button onClick={() => action(tenant.id, '/superadmin/tenants/' + tenant.id + '/status', { action: 'reactivate' }, 'POST')} className={btn + ' text-emerald-300'}>Reactivate</button>
                : tenant.status === 'onboarding' ? <Link href={'/superadmin/onboarding?tenant=' + tenant.id} className={btn + ' text-emerald-300'}>Onboarding</Link>
                  : <button onClick={() => action(tenant.id, '/superadmin/tenants/' + tenant.id + '/status', { action: 'suspend', reason: 'Suspended by platform administrator' }, 'POST', 'Suspend ' + tenant.name + '? The public site and TLS authorization stop until reactivation. Tenant data is kept.')} className={btn + ' text-amber-300'}>Suspend</button>}
              {tenant.subscription ? <button onClick={() => renew(tenant)} disabled={busy === tenant.id} className={btn + ' text-emerald-300'}>Renew</button> : null}
              <button onClick={() => action(tenant.id, '/superadmin/tenants/' + tenant.id, {}, 'DELETE', 'Soft-delete ' + tenant.name + '? Data is retained in the database and the tenant is hidden from the platform.')} className={btn + ' text-red-300'}>Delete</button>
            </div></td>
          </tr>)}
        </DarkTable>
        {data && data.totalPages > 1 ? <div className="mt-4 flex items-center justify-between text-xs text-white/50"><span>Page {data.page} / {data.totalPages}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={btn}>Previous</button><button disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)} className={btn}>Next</button></div></div> : null}
      </Panel>

      <Modal open={Boolean(planFor)} onClose={() => setPlanFor(null)} title={'Change plan · ' + (planFor?.name ?? '')}>
        <form onSubmit={savePlan} className="space-y-3">
          <p className="text-xs text-neutral-500">Current plan: <b>{planFor?.planCode}</b>. A new invoice and payment are created for the new period. Trial start skips the invoice.</p>
          <label className="block"><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Plan</span><select value={planCode} onChange={(e) => setPlanCode(e.target.value)} className={field}>{plans.map((p) => <option key={p.code} value={p.code}>{p.name} — {money(p.priceMonthly)}/month · {money(p.priceYearly)}/year</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Interval</span><select value={interval} onChange={(e) => setIntervalValue(e.target.value)} className={field}><option value="monthly">Monthly</option><option value="yearly">Annual</option></select></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={startTrial} onChange={(e) => setStartTrial(e.target.checked)} /> Start the plan trial (no invoice)</label>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setPlanFor(null)} className="rounded border border-line px-4 py-2 text-sm">Cancel</button><button disabled={busy === 'plan'} className="rounded bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Apply plan change</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(storageFor)} onClose={() => setStorageFor(null)} title={'Extra storage · ' + (storageFor?.name ?? '')}>
        <form onSubmit={saveStorage} className="space-y-3">
          <p className="text-xs text-neutral-500">Current usage: {bytes(storageFor?.storageUsedBytes ?? 0)}. Extra storage is added on top of the plan quota.</p>
          <label className="block"><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Additional storage (GB)</span><input type="number" min={1} max={1000} value={extraGb} onChange={(e) => setExtraGb(Number(e.target.value))} className={field} required /></label>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setStorageFor(null)} className="rounded border border-line px-4 py-2 text-sm">Cancel</button><button disabled={busy === 'storage'} className="rounded bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save storage</button></div>
        </form>
      </Modal>
    </div>
  );
}
