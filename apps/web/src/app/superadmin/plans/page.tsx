'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Panel } from '@/components/superadmin/superadmin-shell';
import { Modal } from '@/components/admin/ui';
import { Pencil } from 'lucide-react';

interface Plan { code: string; name: string; priceMonthly: number; staffSeats: number; articlesPerMonth: number; storageGb: number; epaperPagesPerMonth: number; customDomains: number; pushesPerMonth: number; whiteLabel: boolean; trialDays: number }
const labels: Array<[keyof Plan, string]> = [['name','పేరు'],['priceMonthly','నెల ధర (పైసలు)'],['staffSeats','సిబ్బంది సీట్లు'],['articlesPerMonth','నెలకు వార్తలు'],['storageGb','నిల్వ (GB)'],['epaperPagesPerMonth','నెలకు E-Paper పేజీలు'],['customDomains','కస్టమ్ డొమైన్లు'],['pushesPerMonth','నెలకు పుష్‌లు'],['trialDays','ట్రయల్ రోజులు']];

export default function SuperadminPlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() { try { setPlans(await api<Plan[]>('/superadmin/plans')); } catch (e) { setError(e instanceof Error ? e.message : 'ప్లాన్లు లోడ్ కాలేదు'); } }
  useEffect(() => { load(); }, []);
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (!editing) return; setBusy(true); setError('');
    try { await api('/superadmin/plans/' + editing.code, { method: 'PATCH', body: JSON.stringify(editing) }); setEditing(null); setNotice('ప్లాన్ అప్‌డేట్ అయింది.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'అప్‌డేట్ విఫలమైంది'); }
    finally { setBusy(false); }
  }
  return (
    <div>
      <div className="mb-6"><h1 className="text-2xl font-black md:text-3xl">ప్లాన్లు, ధరలు</h1><p className="mt-1 text-sm text-white/50">ప్లాట్‌ఫారమ్ గ్రాహక ప్లాన్ల పరిమితులు, ధరలు ఇక్కడ నిర్వహించండి. ధరలు పైసలలో (₹1 = 100).</p></div>
      {error ? <div className="mb-4 rounded border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div> : null}
      {notice ? <div className="mb-4 rounded border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</div> : null}
      <div className="grid gap-4 md:grid-cols-3">{plans.map((plan) => <Panel key={plan.code} title={plan.name} action={<button onClick={() => setEditing({ ...plan })} className="rounded border border-white/15 p-1.5 hover:bg-white/10" title="సవరించు"><Pencil size={14} /></button>}>
        <p className="text-3xl font-black">₹{(plan.priceMonthly / 100).toLocaleString('te-IN')}<span className="text-sm font-medium text-white/40"> / నెల</span></p>
        <p className="mt-1 text-[11px] uppercase tracking-wider text-emerald-400">{plan.code}</p>
        <dl className="mt-4 space-y-2 text-xs text-white/60">{couple(plan).map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-b border-white/5 pb-1.5"><dt>{label}</dt><dd className="font-bold text-white">{value}</dd></div>)}</dl>
      </Panel>)}</div>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={'ప్లాన్ సవరణ · ' + (editing?.name ?? '')} wide>
        {editing ? <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">{labels.map(([key, label]) => typeof editing[key] === 'number' ? <label key={key}><span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">{label}</span><input type="number" min={0} value={editing[key] as number} onChange={(e) => setEditing({ ...editing, [key]: Number(e.target.value) })} className="w-full rounded border border-line px-3 py-2 text-sm" /></label> : <label key={key}><span className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-500">{label}</span><input value={editing[key] as string} onChange={(e) => setEditing({ ...editing, [key]: e.target.value })} className="w-full rounded border border-line px-3 py-2 text-sm" /></label>)}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.whiteLabel} onChange={(e) => setEditing({ ...editing, whiteLabel: e.target.checked })} /> వైట్-లేబుల్ అనుమతి</label>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setEditing(null)} className="rounded border border-line px-4 py-2 text-sm">రద్దు</button><button disabled={busy} className="rounded bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50">సేవ్ చేయి</button></div>
        </form> : null}
      </Modal>
    </div>
  );
}

function couple(plan: Plan): Array<[string, string | number]> {
  return [['సిబ్బంది సీట్లు', plan.staffSeats], ['నెలకు వార్తలు', plan.articlesPerMonth.toLocaleString('te-IN')], ['నిల్వ', plan.storageGb + ' GB'], ['E-Paper పేజీలు', plan.epaperPagesPerMonth], ['కస్టమ్ డొమైన్లు', plan.customDomains], ['నెలకు పుష్‌లు', plan.pushesPerMonth.toLocaleString('te-IN')], ['ట్రయల్', plan.trialDays + ' రోజులు']];
}
