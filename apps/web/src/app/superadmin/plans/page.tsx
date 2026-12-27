'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { Modal } from '@/components/admin/ui';
import { Pencil, Plus, Trash2 } from 'lucide-react';

interface Plan {
  code: string; name: string; description: string | null; priceMonthly: number; priceYearly: number; includesDomain: boolean;
  features: string[] | null; graceDays: number; extraStoragePrice: number; domainRegistrationPrice: number; domainRenewalPrice: number;
  staffSeats: number; articlesPerMonth: number; storageGb: number; epaperPagesPerMonth: number; customDomains: number;
  pushesPerMonth: number; whiteLabel: boolean; trialDays: number; isActive: boolean; currency: string;
}
interface Coupon {
  id: string; code: string; description: string | null; percentOff: number; amountOff: number; appliesToPlan: string | null;
  maxRedemptions: number | null; redeemed: number; startsAt: string | null; expiresAt: string | null; isActive: boolean;
}
const money = (paise: number) => '₹' + Math.round(Number(paise ?? 0) / 100).toLocaleString('en-IN');
const field = 'w-full rounded border border-line px-3 py-2 text-sm text-neutral-900';
const btn = 'rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/10';
const planFields: Array<[keyof Plan, string, 'money' | 'number' | 'text' | 'bool']> = [
  ['name', 'Plan name', 'text'],
  ['priceMonthly', 'Monthly price (paise)', 'money'],
  ['priceYearly', 'Annual price (paise)', 'money'],
  ['trialDays', 'Trial days', 'number'],
  ['graceDays', 'Grace period (days)', 'number'],
  ['staffSeats', 'Staff seats', 'number'],
  ['storageGb', 'Storage (GB)', 'number'],
  ['customDomains', 'Custom domains & aliases', 'number'],
  ['epaperPagesPerMonth', 'E-paper pages / month', 'number'],
  ['articlesPerMonth', 'Articles / month', 'number'],
  ['pushesPerMonth', 'Push notifications / month', 'number'],
  ['extraStoragePrice', 'Extra storage price per GB (paise)', 'money'],
  ['domainRegistrationPrice', 'Domain registration cost (paise)', 'money'],
  ['domainRenewalPrice', 'Domain renewal cost (paise)', 'money'],
  ['includesDomain', 'Standard domain included with annual billing', 'bool'],
  ['whiteLabel', 'White-label allowed', 'bool'],
];
const emptyCoupon = { code: '', description: '', percentOff: 0, amountOff: 0, appliesToPlan: '', maxRedemptions: '', expiresAt: '', isActive: true };

export default function SuperadminPlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [editing, setEditing] = useState<(Plan & { featuresText: string }) | null>(null);
  const [couponForm, setCouponForm] = useState<{ id?: string; code: string; description: string; percentOff: number; amountOff: number; appliesToPlan: string; maxRedemptions: string; expiresAt: string; isActive: boolean }>({ ...emptyCoupon });
  const [showCoupon, setShowCoupon] = useState(false);
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try { const [p, c] = await Promise.all([api<Plan[]>('/superadmin/plans'), api<Coupon[]>('/superadmin/coupons')]); setPlans(p); setCoupons(c); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load plans'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function savePlan(event: React.FormEvent) {
    event.preventDefault(); if (!editing) return; setBusy('plan'); setError('');
    try {
      const { featuresText, ...rest } = editing;
      const payload: Record<string, unknown> = { ...rest, features: featuresText.split(',').map((f) => f.trim()).filter(Boolean) };
      delete payload.code;
      await api('/superadmin/plans/' + editing.code, { method: 'PATCH', body: JSON.stringify(payload) });
      setEditing(null); setNotice('Plan updated.'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not update the plan'); } finally { setBusy(''); }
  }
  function openCoupon(coupon?: Coupon) {
    if (coupon) setCouponForm({ id: coupon.id, code: coupon.code, description: coupon.description ?? '', percentOff: coupon.percentOff, amountOff: coupon.amountOff, appliesToPlan: coupon.appliesToPlan ?? '', maxRedemptions: coupon.maxRedemptions ? String(coupon.maxRedemptions) : '', expiresAt: coupon.expiresAt ? new Date(coupon.expiresAt).toISOString().slice(0, 16) : '', isActive: coupon.isActive });
    else setCouponForm({ ...emptyCoupon });
    setShowCoupon(true);
  }
  async function saveCoupon(event: React.FormEvent) {
    event.preventDefault(); setBusy('coupon'); setError('');
    try {
      const payload: Record<string, unknown> = {
        code: couponForm.code.trim().toUpperCase(), description: couponForm.description || null, percentOff: Number(couponForm.percentOff) || 0,
        amountOff: Number(couponForm.amountOff) || 0, appliesToPlan: couponForm.appliesToPlan || null,
        maxRedemptions: couponForm.maxRedemptions ? Number(couponForm.maxRedemptions) : null,
        expiresAt: couponForm.expiresAt ? new Date(couponForm.expiresAt).toISOString() : null, isActive: couponForm.isActive,
      };
      await api(couponForm.id ? '/superadmin/coupons/' + couponForm.id : '/superadmin/coupons', { method: couponForm.id ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      setShowCoupon(false); setNotice('Coupon saved.'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the coupon'); } finally { setBusy(''); }
  }
  async function toggleCoupon(coupon: Coupon) {
    try { await api('/superadmin/coupons/' + coupon.id, { method: 'PATCH', body: JSON.stringify({ isActive: !coupon.isActive }) }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not update the coupon'); }
  }
  async function removeCoupon(coupon: Coupon) {
    if (!window.confirm('Delete coupon ' + coupon.code + '?')) return;
    try { await api('/superadmin/coupons/' + coupon.id, { method: 'DELETE' }); setNotice('Coupon deleted.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not delete the coupon'); }
  }

  return (
    <div>
      <PageTitle title="Plans & coupons" subtitle="Dynamic plans control pricing, limits, trials, grace periods and domain costs. All amounts are stored in paise (₹1 = 100 paise)." />
      <Notice error={error} notice={notice} />
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => <Panel key={plan.code} title={plan.name} action={<button onClick={() => setEditing({ ...plan, featuresText: (plan.features ?? []).join(', ') })} className={btn} title="Edit plan"><Pencil size={13} /></button>}>
          <p className="text-3xl font-black">{money(plan.priceMonthly)}<span className="text-sm font-medium text-white/40"> / month</span></p>
          <p className="mt-1 text-sm text-white/55">{money(plan.priceYearly)} / year {plan.includesDomain ? '· standard domain included' : ''}</p>
          <p className="mt-1 text-[11px] uppercase tracking-wider text-emerald-400">{plan.code} {plan.isActive ? '' : '· inactive'}</p>
          <dl className="mt-4 space-y-1.5 text-xs text-white/60">
            {[['Staff seats', plan.staffSeats], ['Storage', plan.storageGb + ' GB'], ['Custom domains', plan.customDomains], ['E-paper pages / month', plan.epaperPagesPerMonth], ['Articles / month', plan.articlesPerMonth.toLocaleString('en-IN')], ['Pushes / month', plan.pushesPerMonth.toLocaleString('en-IN')], ['Free trial', plan.trialDays + ' days'], ['Grace period', plan.graceDays + ' days'], ['Extra storage / GB', money(plan.extraStoragePrice)], ['Domain registration', money(plan.domainRegistrationPrice)], ['Domain renewal', money(plan.domainRenewalPrice)], ['White-label', plan.whiteLabel ? 'Yes' : 'No']].map(([label, value]) => <div key={String(label)} className="flex justify-between gap-3 border-b border-white/5 pb-1"><dt>{label}</dt><dd className="font-bold text-white">{value}</dd></div>)}
          </dl>
          {(plan.features ?? []).length ? <div className="mt-3 flex flex-wrap gap-1">{(plan.features ?? []).map((f) => <span key={f} className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-white/70">{f}</span>)}</div> : null}
        </Panel>)}
      </div>

      <Panel title="Discount coupons" className="mt-5" action={<button onClick={() => openCoupon()} className="inline-flex items-center gap-1 rounded bg-emerald-500 px-3 py-1.5 text-xs font-bold text-[#07120c]"><Plus size={13} /> New coupon</button>}>
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="text-[10px] uppercase tracking-wider text-white/40"><tr><th className="px-3 py-2 first:pl-0">Code</th><th className="px-3 py-2">Discount</th><th className="px-3 py-2">Applies to</th><th className="px-3 py-2">Redemptions</th><th className="px-3 py-2">Expires</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Actions</th></tr></thead><tbody className="divide-y divide-white/10">
          {coupons.map((c) => <tr key={c.id}><td className="py-2 pr-3 font-mono font-bold">{c.code}<p className="font-sans text-[11px] font-normal text-white/40">{c.description}</p></td><td className="px-3 py-2 text-xs">{c.percentOff ? c.percentOff + '% off' : money(c.amountOff) + ' off'}</td><td className="px-3 py-2 text-xs capitalize">{c.appliesToPlan ?? 'All plans'}</td><td className="px-3 py-2 text-xs">{c.redeemed}{c.maxRedemptions ? ' / ' + c.maxRedemptions : ''}</td><td className="px-3 py-2 text-xs">{c.expiresAt ? new Date(c.expiresAt).toLocaleDateString('en-IN') : 'Never'}</td><td className="px-3 py-2"><button onClick={() => toggleCoupon(c)} className={'rounded px-2 py-0.5 text-[10px] font-bold ' + (c.isActive ? 'bg-green-500/20 text-green-300' : 'bg-white/10 text-white/40')}>{c.isActive ? 'Active' : 'Inactive'}</button></td><td className="px-3 py-2"><div className="flex justify-end gap-1"><button onClick={() => openCoupon(c)} className={btn}>Edit</button><button onClick={() => removeCoupon(c)} className={btn + ' text-red-300'}><Trash2 size={12} /></button></div></td></tr>)}
          {!coupons.length ? <tr><td colSpan={7} className="py-8 text-center text-sm text-white/40">No coupons yet.</td></tr> : null}
        </tbody></table></div>
      </Panel>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={'Edit plan · ' + (editing?.name ?? '')} wide>
        {editing ? <form onSubmit={savePlan} className="grid gap-3 sm:grid-cols-2">
          {planFields.map(([key, label, kind]) => kind === 'bool'
            ? <label key={key} className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={Boolean(editing[key])} onChange={(e) => setEditing({ ...editing, [key]: e.target.checked })} /> {label}</label>
            : <label key={key}><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">{label}</span><input type={kind === 'number' || kind === 'money' ? 'number' : 'text'} min={kind === 'text' ? undefined : 0} value={String(editing[key] ?? '')} onChange={(e) => setEditing({ ...editing, [key]: kind === 'text' ? e.target.value : Number(e.target.value) })} className={field} /></label>)}
          <label className="sm:col-span-2"><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Description</span><input value={editing.description ?? ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className={field} /></label>
          <label className="sm:col-span-2"><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Feature list (comma separated)</span><textarea rows={2} value={editing.featuresText} onChange={(e) => setEditing({ ...editing, featuresText: e.target.value })} className={field} /></label>
          <p className="text-[11px] text-neutral-500 sm:col-span-2">Starter: {money(50000)}/month, {money(600000)}/year. Price inputs are in paise: ₹500 = 50000, ₹6,000 = 600000.</p>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setEditing(null)} className="rounded border border-line px-4 py-2 text-sm">Cancel</button><button disabled={busy === 'plan'} className="rounded bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save plan</button></div>
        </form> : null}
      </Modal>

      <Modal open={showCoupon} onClose={() => setShowCoupon(false)} title={couponForm.id ? 'Edit coupon' : 'New coupon'}>
        <form onSubmit={saveCoupon} className="grid gap-3 sm:grid-cols-2">
          <label><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Code</span><input required value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} className={field} placeholder="LAUNCH20" /></label>
          <label><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Applies to plan</span><select value={couponForm.appliesToPlan} onChange={(e) => setCouponForm({ ...couponForm, appliesToPlan: e.target.value })} className={field}><option value="">All plans</option>{plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
          <label><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Percent off</span><input type="number" min={0} max={100} value={couponForm.percentOff} onChange={(e) => setCouponForm({ ...couponForm, percentOff: Number(e.target.value) })} className={field} /></label>
          <label><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Amount off (paise)</span><input type="number" min={0} value={couponForm.amountOff} onChange={(e) => setCouponForm({ ...couponForm, amountOff: Number(e.target.value) })} className={field} /></label>
          <label><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Max redemptions</span><input type="number" min={1} value={couponForm.maxRedemptions} onChange={(e) => setCouponForm({ ...couponForm, maxRedemptions: e.target.value })} className={field} placeholder="Unlimited" /></label>
          <label><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Expires at</span><input type="datetime-local" value={couponForm.expiresAt} onChange={(e) => setCouponForm({ ...couponForm, expiresAt: e.target.value })} className={field} /></label>
          <label className="sm:col-span-2"><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Description</span><input value={couponForm.description} onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })} className={field} /></label>
          <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={couponForm.isActive} onChange={(e) => setCouponForm({ ...couponForm, isActive: e.target.checked })} /> Active</label>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setShowCoupon(false)} className="rounded border border-line px-4 py-2 text-sm">Cancel</button><button disabled={busy === 'coupon'} className="rounded bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save coupon</button></div>
        </form>
      </Modal>
    </div>
  );
}
