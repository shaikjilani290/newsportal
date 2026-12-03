'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Panel } from '@/components/superadmin/superadmin-shell';
import { Modal, StatusBadge } from '@/components/admin/ui';
import { Building2, ExternalLink, Plus, RefreshCw, Search, ShieldCheck, UserCog, X } from 'lucide-react';

interface TenantRow { id: string; slug: string; name: string; status: string; planCode: string; primaryDomain: string | null; url: string; users: number; articles: number; trialEndsAt: string | null; createdAt: string; storageUsedBytes: number }
interface TenantPayload { items: TenantRow[]; total: number; page: number; pageSize: number; totalPages: number }
interface PlanRow { code: string; name: string; priceMonthly: number; maxArticlesPerMonth: number | null; maxStorageBytes: number | null }

const emptyForm = { organization: '', slug: '', adminName: '', adminEmail: '', password: '', language: 'te', region: 'Telangana', theme: 'classic', template: 'telangana' };

export default function SuperadminTenantsPage() {
  const [data, setData] = useState<TenantPayload | null>(null);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [planFor, setPlanFor] = useState<TenantRow | null>(null);
  const [planCode, setPlanCode] = useState('free');
  const [reason] = useState('');

  const load = useCallback(async () => {
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (q.trim()) query.set('q', q.trim());
      if (status) query.set('status', status);
      setData(await api<TenantPayload>('/superadmin/tenants?' + query.toString()));
    } catch (e) { setError(e instanceof Error ? e.message : 'ప్రచురణలు లోడ్ కాలేదు'); }
  }, [page, q, status]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api<PlanRow[]>('/superadmin/plans').then(setPlans).catch(() => undefined); }, []);

  async function createTenant(event: React.FormEvent) {
    event.preventDefault(); setBusy('create'); setError(''); setNotice('');
    try {
      const created = await api<{ tenant: { name: string; url: string } }>('/superadmin/tenants', { method: 'POST', body: JSON.stringify(form) });
      setCreateOpen(false); setForm(emptyForm); setNotice(created.tenant?.name ? created.tenant.name + ' విజయవంతంగా సృష్టించబడింది.' : 'ప్రచురణ సృష్టించబడింది.'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'సృష్టించలేకపోయాం'); }
    finally { setBusy(''); }
  }
  async function action(id: string, path: string, body: Record<string, unknown>, method: 'POST' | 'DELETE') {
    const confirmations: Record<string, string> = {
      suspend: 'ఈ ప్రచురణను సస్పెండ్ చేయాలా? పాఠకులకు సైట్ నిలిపివేయబడుతుంది.',
      delete: 'ఈ ప్రచురణను తొలగించాలా? ఇది తిరిగి మార్చలేని చర్య.',
    };
    const key = method === 'DELETE' ? 'delete' : String(body.action ?? '');
    if (confirmations[key] && !window.confirm(confirmations[key])) return;
    setBusy(id); setError(''); setNotice('');
    try { await api(path, { method, body: JSON.stringify(body) }); setNotice('చర్య పూర్తయింది.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'చర్య విఫలమైంది'); }
    finally { setBusy(''); }
  }
  async function impersonate(tenant: TenantRow) {
    setBusy(tenant.id); setError('');
    try {
      const result = await api<{ url: string }>('/superadmin/tenants/' + tenant.id + '/impersonate', { method: 'POST', body: '{}' });
      window.open(result.url, '_blank', 'noopener,noreferrer');
      setNotice('ఇంపర్సనేషన్ లింక్ కొత్త ట్యాబ్‌లో తెరిచారు. ఇది 2 నిమిషాలు చెల్లుతుంది.');
    } catch (e) { setError(e instanceof Error ? e.message : 'ఇంపర్సనేషన్ విఫలమైంది'); }
    finally { setBusy(''); }
  }
  async function savePlan(event: React.FormEvent) {
    event.preventDefault(); if (!planFor) return;
    setBusy('plan-' + planFor.id); setError('');
    try { await api('/superadmin/tenants/' + planFor.id + '/plan', { method: 'POST', body: JSON.stringify({ planCode, months: 1 }) }); setPlanFor(null); setNotice('ప్లాన్ మార్చబడింది.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'ప్లాన్ మార్చలేకపోయాం'); }
    finally { setBusy(''); }
  }
  function update(key: keyof typeof emptyForm, value: string) { setForm((prev) => ({ ...prev, [key]: value })); }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-black md:text-3xl">ప్రచురణలు</h1><p className="mt-1 text-sm text-white/50">టెనెంట్లను సృష్టించండి, ప్లాన్లు మార్చండి, సస్పెండ్ చేయండి లేదా నిర్వాహకులుగా ప్రవేశించండి.</p></div><div className="flex gap-2"><button onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-2 rounded bg-emerald-500 px-4 py-2 text-sm font-bold text-[#07120c]"><Plus size={16} /> కొత్త ప్రచురణ</button><button onClick={() => load()} className="rounded border border-white/15 px-3 py-2" title="రిఫ్రెష్"><RefreshCw size={16} /></button></div></div>
      {error ? <div className="mb-4 rounded border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div> : null}
      {notice ? <div className="mb-4 rounded border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</div> : null}
      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <label className="flex min-w-56 flex-1 items-center gap-2 rounded border border-white/15 bg-[#0f1115] px-3 py-2"><Search size={15} className="text-white/40" /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="పేరు, slug లేదా డొమైన్" className="w-full bg-transparent text-sm outline-none placeholder:text-white/30" /></label>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm"><option value="">అన్ని స్థితులు</option><option value="active">యాక్టివ్</option><option value="trial">ట్రయల్</option><option value="past_due">పేమెంట్ పెండింగ్</option><option value="suspended">సస్పెండ్</option></select>
          <span className="text-xs text-white/40">{data?.total ?? 0} ప్రచురణలు</span>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="text-[10px] uppercase tracking-wider text-white/40"><tr><th className="pb-2 pr-3">ప్రచురణ</th><th className="px-3 py-2">ప్లాన్</th><th className="px-3 py-2">పాఠకులు</th><th className="px-3 py-2">వార్తలు</th><th className="px-3 py-2">స్థితి</th><th className="px-3 py-2">సృష్టించిన తేదీ</th><th className="px-3 py-2 text-right">చర్యలు</th></tr></thead><tbody className="divide-y divide-white/10">
          {data?.items.map((tenant) => <tr key={tenant.id} className="align-middle hover:bg-white/[0.02]">
            <td className="py-3 pr-3"><p className="font-bold">{tenant.name}</p><p className="text-[11px] text-white/40">/{tenant.slug} · {tenant.primaryDomain ?? '—'}</p></td>
            <td className="px-3 py-3"><span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase">{tenant.planCode}</span></td>
            <td className="px-3 py-3">{tenant.users}</td><td className="px-3 py-3">{tenant.articles}</td>
            <td className="px-3 py-3"><StatusBadge status={tenant.status} /></td>
            <td className="px-3 py-3 text-xs text-white/40">{new Date(tenant.createdAt).toLocaleDateString('te-IN')}</td>
            <td className="px-3 py-3"><div className="flex flex-wrap justify-end gap-1">
              <a href={tenant.url} target="_blank" rel="noreferrer" className="rounded border border-white/10 p-1.5 hover:bg-white/10" title="సైట్ చూడండి"><ExternalLink size={14} /></a>
              <button disabled={busy === tenant.id} onClick={() => impersonate(tenant)} className="rounded border border-white/10 p-1.5 hover:bg-white/10" title="నిర్వాహకుడిగా ప్రవేశించండి"><UserCog size={14} /></button>
              <button onClick={() => { setPlanFor(tenant); setPlanCode(tenant.planCode); }} className="rounded border border-white/10 px-2 py-1 text-[11px] hover:bg-white/10">ప్లాన్</button>
              {tenant.status === 'suspended' ? <button onClick={() => action(tenant.id, '/superadmin/tenants/' + tenant.id + '/status', { action: 'reactivate' }, 'POST')} className="rounded bg-emerald-500/15 px-2 py-1 text-[11px] text-emerald-300">పునరుద్ధరించు</button> : <button onClick={() => action(tenant.id, '/superadmin/tenants/' + tenant.id + '/status', { action: 'suspend', reason: reason || undefined }, 'POST')} className="rounded bg-amber-500/10 px-2 py-1 text-[11px] text-amber-300">సస్పెండ్</button>}
              <button onClick={() => action(tenant.id, '/superadmin/tenants/' + tenant.id, {}, 'DELETE')} className="rounded bg-red-500/10 px-2 py-1 text-[11px] text-red-300" title="తొలగించు"><X size={13} /></button>
            </div></td>
          </tr>)}
        </tbody></table></div>
        {data && !data.items.length ? <div className="py-12 text-center"><Building2 className="mx-auto text-white/25" size={30} /><p className="mt-2 text-sm text-white/50">ప్రచురణలు కనుగొనబడలేదు.</p></div> : null}
        {data && data.totalPages > 1 ? <div className="mt-4 flex items-center justify-between text-xs text-white/50"><span>పేజీ {data.page} / {data.totalPages}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border border-white/15 px-3 py-1.5 disabled:opacity-40">వెనుక</button><button disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border border-white/15 px-3 py-1.5 disabled:opacity-40">ముందు</button></div></div> : null}
      </Panel>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="కొత్త ప్రచురణ ప్రారంభించండి" wide>
        <form onSubmit={createTenant} className="grid gap-3 sm:grid-cols-2">
          <label className="sm:col-span-2"><span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">సంస్థ పేరు</span><input required value={form.organization} onChange={(e) => update('organization', e.target.value)} className="w-full rounded border border-line px-3 py-2 text-sm" /></label>
          <label><span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">Slug</span><input required pattern="[a-z0-9][a-z0-9-]{1,48}[a-z0-9]" value={form.slug} onChange={(e) => update('slug', e.target.value.toLowerCase())} placeholder="praja-vani" className="w-full rounded border border-line px-3 py-2 text-sm" /><span className="text-[10px] text-neutral-400">demo.localtest.me వంటి ఉప-డొమైన్</span></label>
          <label><span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">ప్రాంతం</span><input value={form.region} onChange={(e) => update('region', e.target.value)} className="w-full rounded border border-line px-3 py-2 text-sm" /></label>
          <label><span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">నిర్వాహకుడి పేరు</span><input required value={form.adminName} onChange={(e) => update('adminName', e.target.value)} className="w-full rounded border border-line px-3 py-2 text-sm" /></label>
          <label><span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">నిర్వాహకుడి ఈమెయిల్</span><input required type="email" value={form.adminEmail} onChange={(e) => update('adminEmail', e.target.value)} className="w-full rounded border border-line px-3 py-2 text-sm" /></label>
          <label className="sm:col-span-2"><span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">తాత్కాలిక పాస్‌వర్డ్</span><input required type="text" value={form.password} onChange={(e) => update('password', e.target.value)} placeholder="కనీసం 10 అక్షరాలు, పెద్ద/చిన్న అక్షరం, సంఖ్య, చిహ్నం" className="w-full rounded border border-line px-3 py-2 text-sm font-mono" /></label>
          <label><span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">భాష</span><select value={form.language} onChange={(e) => update('language', e.target.value)} className="w-full rounded border border-line px-3 py-2 text-sm"><option value="te">తెలుగు</option><option value="en">English</option></select></label>
          <label><span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">టెంప్లేట్</span><select value={form.template} onChange={(e) => update('template', e.target.value)} className="w-full rounded border border-line px-3 py-2 text-sm"><option value="telangana">తెలంగాణ</option><option value="andhra">ఆంధ్ర</option><option value="national">జాతీయ</option></select></label>
          <div className="sm:col-span-2 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"><ShieldCheck size={14} className="mr-1 inline" /> ప్రచురణ ట్రయల్ ప్లాన్‌లో సృష్టించబడుతుంది. ఈమెయిల్, DNS మాన్యువల్ దశలు RUNBOOK.md లో ఉన్నాయి.</div>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setCreateOpen(false)} className="rounded border border-line px-4 py-2 text-sm">రద్దు</button><button disabled={busy === 'create'} className="rounded bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy === 'create' ? 'సృష్టిస్తోంది...' : 'ప్రచురణ సృష్టించు'}</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(planFor)} onClose={() => setPlanFor(null)} title={'ప్లాన్ మార్చండి · ' + (planFor?.name ?? '')}>
        <form onSubmit={savePlan} className="space-y-3">
          <p className="text-xs text-neutral-500">{planFor?.slug} ప్రస్తుతం <b>{planFor?.planCode}</b> ప్లాన్‌లో ఉంది. మార్పు వెంటనే అమలవుతుంది.</p>
          <select value={planCode} onChange={(e) => setPlanCode(e.target.value)} className="w-full rounded border border-line px-3 py-2 text-sm">{plans.map((plan) => <option key={plan.code} value={plan.code}>{plan.name} — ₹{(plan.priceMonthly / 100).toLocaleString('te-IN')}/నెల</option>)}</select>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setPlanFor(null)} className="rounded border border-line px-4 py-2 text-sm">రద్దు</button><button disabled={busy.startsWith('plan-')} className="rounded bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50">ప్లాన్ అమలు చేయి</button></div>
        </form>
      </Modal>
    </div>
  );
}