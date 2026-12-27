'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/client-api';
import { Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { Spinner } from '@/components/admin/ui';
import { Check, Globe, Lock, Rocket } from 'lucide-react';

interface StepInfo { step: number; key: string; label: string; done: boolean }
interface DomainRow { id: string; domain: string; kind: string; status: string; sslStatus: string; isPrimary: boolean; verificationToken: string; failureReason: string | null; instructions: { records: Array<{ type: string; name: string; value: string }> } }
interface LogRow { id: string; action: string; status: string; message: string | null; createdAt: string; domainId: string | null }
interface OnboardingStatus {
  tenant: { id: string; slug: string; name: string; status: string; planCode: string; planInterval: string; primaryDomain: string | null; publicLanguage: string; contentLanguage: string; dashboardLanguage: string; onboardingStep: number; onboardingCompleted: boolean; business: Record<string, unknown> | null; branding: Record<string, unknown> | null; settings: Record<string, unknown> | null };
  admin: { id: string; name: string; email: string } | null;
  subscription: { status: string; interval: string; amount: number; currentPeriodEnd: string | null } | null;
  domains: DomainRow[]; logs: LogRow[]; steps: StepInfo[]; currentStep: number;
}
interface PlanRow { code: string; name: string; priceMonthly: number; priceYearly: number; trialDays: number; includesDomain: boolean }
interface TenantRow { id: string; name: string; slug: string; status: string; planCode: string; createdAt: string }

const money = (paise: number) => '₹' + Math.round(Number(paise ?? 0) / 100).toLocaleString('en-IN');
const startFormInitial = {
  organization: '', slug: '', legalName: '', phone: '', address: '', gstin: '', region: 'Telangana',
  adminName: '', adminEmail: '', password: '', planCode: 'starter', interval: 'yearly',
  publicLanguage: 'te', contentLanguage: 'te', theme: 'classic', domainMode: 'platform', customDomain: '',
};
const field = 'w-full rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm text-white outline-none focus:border-emerald-400';
const labelCls = 'mb-1 block text-[11px] uppercase tracking-wider text-white/45';
const subBtn = 'rounded border border-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/10 disabled:opacity-40';
const primaryBtn = 'rounded bg-emerald-500 px-4 py-2 text-sm font-bold text-[#07120c] disabled:opacity-50';

export default function OnboardingPage() {
  const [tenantId, setTenantId] = useState('');
  const [status, setStatus] = useState<OnboardingStatus | null>(null);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [pending, setPending] = useState<TenantRow[]>([]);
  const [step, setStep] = useState(1);
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ ...startFormInitial });
  const [planCode, setPlanCode] = useState('starter'); const [interval, setIntervalValue] = useState('yearly'); const [startTrial, setStartTrial] = useState(true);
  const [domainMode, setDomainMode] = useState<'platform' | 'custom'>('platform'); const [customDomain, setCustomDomain] = useState(''); const [alias, setAlias] = useState(false);
  const [branding, setBranding] = useState({ siteName: '', tagline: '', primaryColor: '#b91c1c', accentColor: '#f59e0b', pwaShortName: '', logoKey: '' as string | null, logoUrl: '' });
  const [language, setLanguage] = useState({ publicLanguage: 'te', contentLanguage: 'te' });
  const [theme, setTheme] = useState('classic');
  const [activatedUrl, setActivatedUrl] = useState('');

  const loadStatus = useCallback(async (id: string) => {
    try {
      const value = await api<OnboardingStatus>('/superadmin/onboarding/' + id);
      setStatus(value);
      setStep(value.currentStep);
      setPlanCode(value.tenant.planCode || 'starter');
      setIntervalValue(value.tenant.planInterval || 'yearly');
      setLanguage({ publicLanguage: value.tenant.publicLanguage || 'te', contentLanguage: value.tenant.contentLanguage || 'te' });
      setTheme(String((value.tenant.branding as Record<string, unknown> | null)?.theme ?? 'classic'));
      setBranding((current) => ({
        ...current,
        siteName: value.tenant.name,
        tagline: String((value.tenant.settings as Record<string, unknown> | null)?.taglineTe ?? ''),
        primaryColor: String((value.tenant.branding as Record<string, unknown> | null)?.primaryColor ?? '#b91c1c'),
        accentColor: String((value.tenant.branding as Record<string, unknown> | null)?.accentColor ?? '#f59e0b'),
        pwaShortName: String((value.tenant.branding as Record<string, unknown> | null)?.pwaShortName ?? ''),
        logoKey: typeof (value.tenant.branding as Record<string, unknown> | null)?.logoKey === 'string' ? String((value.tenant.branding as Record<string, unknown> | null)?.logoKey) : null,
        logoUrl: typeof (value.tenant.branding as Record<string, unknown> | null)?.logoKey === 'string' ? '/api/media/' + String((value.tenant.branding as Record<string, unknown> | null)?.logoKey) : '',
      }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load onboarding status'); }
  }, []);

  useEffect(() => {
    const queryId = new URLSearchParams(window.location.search).get('tenant') ?? window.localStorage.getItem('np_onboarding_tenant') ?? '';
    api<PlanRow[]>('/superadmin/plans').then(setPlans).catch(() => undefined);
    api<{ items: TenantRow[] }>('/superadmin/tenants?status=onboarding&pageSize=20').then((r) => setPending(r.items)).catch(() => undefined);
    if (queryId) { setTenantId(queryId); loadStatus(queryId); }
  }, [loadStatus]);

  async function resume(id: string) {
    setTenantId(id); setError(''); setNotice(''); setActivatedUrl('');
    window.localStorage.setItem('np_onboarding_tenant', id);
    window.history.replaceState(null, '', '/superadmin/onboarding?tenant=' + encodeURIComponent(id));
    await loadStatus(id);
  }
  function resetWizard() {
    setTenantId(''); setStatus(null); setStep(1); setError(''); setNotice(''); setActivatedUrl('');
    window.localStorage.removeItem('np_onboarding_tenant');
    window.history.replaceState(null, '', '/superadmin/onboarding');
  }

  async function start(event: React.FormEvent) {
    event.preventDefault(); setBusy('start'); setError(''); setNotice('');
    try {
      const payload = { ...form, interval: form.interval, customDomain: form.domainMode === 'custom' && form.customDomain ? form.customDomain : undefined };
      const created = await api<{ tenantId: string }>('/superadmin/onboarding', { method: 'POST', body: JSON.stringify(payload) });
      setTenantId(created.tenantId);
      window.localStorage.setItem('np_onboarding_tenant', created.tenantId);
      window.history.replaceState(null, '', '/superadmin/onboarding?tenant=' + encodeURIComponent(created.tenantId));
      setNotice('Tenant and owner account created. Continue with the plan and domain steps.');
      await loadStatus(created.tenantId);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start onboarding'); } finally { setBusy(''); }
  }

  async function refresh(message: string) { if (!tenantId) return; setNotice(message); await loadStatus(tenantId); }

  async function savePlan() {
    if (!tenantId) return; setBusy('plan'); setError('');
    try { await api('/superadmin/onboarding/' + tenantId + '/plan', { method: 'PATCH', body: JSON.stringify({ planCode, interval, startTrial, markPaid: !startTrial }) }); await refresh('Subscription plan saved.'); setStep(4); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save the plan'); } finally { setBusy(''); }
  }
  async function addDomain() {
    if (!tenantId) return; setBusy('domain'); setError('');
    try { await api('/superadmin/onboarding/' + tenantId + '/domain', { method: 'POST', body: JSON.stringify({ mode: domainMode, domain: domainMode === 'custom' ? customDomain : undefined, alias }) }); setCustomDomain(''); await refresh('Domain added. Add the DNS records shown below, then verify.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not add the domain'); } finally { setBusy(''); }
  }
  async function verifyDomain(domainId: string) {
    if (!tenantId) return; setBusy('verify-' + domainId); setError('');
    try { const r = await api<{ message?: string; status?: string }>('/superadmin/onboarding/' + tenantId + '/domains/' + domainId + '/verify', { method: 'POST' }); await refresh(r.message || 'Domain verification finished (' + (r.status ?? 'done') + ').'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Verification failed'); } finally { setBusy(''); }
  }
  async function provisionDomain(domainId: string) {
    if (!tenantId) return; setBusy('prov-' + domainId); setError('');
    try { const r = await api<{ domain?: { status?: string; sslStatus?: string } }>('/superadmin/onboarding/' + tenantId + '/domains/' + domainId + '/provision', { method: 'POST' }); await refresh('Provisioning finished: domain ' + (r.domain?.status ?? 'updated') + ', SSL ' + (r.domain?.sslStatus ?? 'pending') + '.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Provisioning failed'); } finally { setBusy(''); }
  }
  async function saveBranding(event: React.FormEvent) {
    event.preventDefault(); if (!tenantId) return; setBusy('branding'); setError('');
    try {
      await api('/superadmin/onboarding/' + tenantId + '/branding', { method: 'PATCH', body: JSON.stringify({ siteName: branding.siteName, tagline: branding.tagline || null, primaryColor: branding.primaryColor, accentColor: branding.accentColor, pwaShortName: branding.pwaShortName || null, logoKey: branding.logoKey || null }) });
      await refresh('Branding saved.'); setStep(6);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save branding'); } finally { setBusy(''); }
  }
  async function uploadLogo(file: File) {
    if (!tenantId) return; setBusy('logo'); setError('');
    try { const fd = new FormData(); fd.append('file', file); const r = await api<{ logoKey: string; url: string }>('/superadmin/onboarding/' + tenantId + '/logo', { method: 'POST', body: fd }); setBranding((current) => ({ ...current, logoKey: r.logoKey, logoUrl: r.url })); setNotice('Logo uploaded. Save branding to apply it.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Logo upload failed'); } finally { setBusy(''); }
  }
  async function saveLanguage(nextStep: number, withTheme: boolean) {
    if (!tenantId) return; setBusy('language'); setError('');
    try { await api('/superadmin/onboarding/' + tenantId + '/language', { method: 'PATCH', body: JSON.stringify({ ...language, ...(withTheme ? { theme } : {}) }) }); await refresh(withTheme ? 'Theme and languages saved. The dashboard default stays English.' : 'Languages saved. The dashboard default stays English.'); setStep(nextStep); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save languages'); } finally { setBusy(''); }
  }
  async function activate() {
    if (!tenantId) return; setBusy('activate'); setError('');
    try { const r = await api<{ url: string }>('/superadmin/onboarding/' + tenantId + '/activate', { method: 'POST' }); setActivatedUrl(r.url); await refresh('Newspaper website activated.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Activation failed'); } finally { setBusy(''); }
  }

  const primaryDomain = status?.domains.find((d) => d.isPrimary) ?? status?.domains[0];
  const readyToActivate = Boolean(status?.domains.some((d) => ['ssl_active', 'verified', 'provisioning'].includes(d.status)));

  if (!tenantId) {
    return (
      <div>
        <PageTitle title="Tenant onboarding" subtitle="Ten steps: business details, owner account, plan, domain, branding, languages, theme, DNS verification, hosting/SSL and activation." />
        <Notice error={error} notice={notice} />
        {pending.length ? <Panel title="Continue an onboarding in progress" className="mb-4"><div className="flex flex-wrap gap-2">{pending.map((t) => <button key={t.id} onClick={() => resume(t.id)} className="rounded border border-white/15 px-3 py-2 text-left text-xs hover:bg-white/10"><span className="block font-bold">{t.name}</span><span className="text-white/40">{t.slug} · step {t.planCode}</span></button>)}</div></Panel> : null}
        <form onSubmit={start} className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <Panel title="Step 1 · Newspaper name and business details">
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={labelCls}>Newspaper name *</span><input required value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} className={field} placeholder="Praja Vani" /></label>
              <label><span className={labelCls}>Slug (platform subdomain) *</span><input required pattern="[a-z0-9][a-z0-9-]{1,48}[a-z0-9]" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} className={field} placeholder="praja-vani" /></label>
              <label><span className={labelCls}>Legal business name</span><input value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} className={field} /></label>
              <label><span className={labelCls}>Phone</span><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={field} /></label>
              <label className="sm:col-span-2"><span className={labelCls}>Address</span><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={field} /></label>
              <label><span className={labelCls}>GSTIN</span><input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className={field} /></label>
              <label><span className={labelCls}>Region / state</span><input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} className={field} /></label>
            </div>
            <div className="mt-5 rounded border border-white/10 p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">Step 2 · Tenant owner account</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label><span className={labelCls}>Owner name *</span><input required value={form.adminName} onChange={(e) => setForm({ ...form, adminName: e.target.value })} className={field} /></label>
                <label><span className={labelCls}>Owner email *</span><input required type="email" value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} className={field} /></label>
                <label className="sm:col-span-2"><span className={labelCls}>Temporary password *</span><input required type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={field + ' font-mono'} placeholder="Min 10 chars, upper/lower, number, symbol" /></label>
              </div>
            </div>
          </Panel>
          <div className="space-y-4">
            <Panel title="Steps 3–7 · Initial choices">
              <div className="grid gap-3 sm:grid-cols-2">
                <label><span className={labelCls}>Plan</span><select value={form.planCode} onChange={(e) => setForm({ ...form, planCode: e.target.value })} className={field}>{plans.map((p) => <option key={p.code} value={p.code}>{p.name} — {money(p.priceMonthly)}/mo</option>)}</select></label>
                <label><span className={labelCls}>Billing interval</span><select value={form.interval} onChange={(e) => setForm({ ...form, interval: e.target.value })} className={field}><option value="monthly">Monthly</option><option value="yearly">Annual</option></select></label>
                <label><span className={labelCls}>Public website language</span><select value={form.publicLanguage} onChange={(e) => setForm({ ...form, publicLanguage: e.target.value })} className={field}><option value="te">Telugu</option><option value="en">English</option></select></label>
                <label><span className={labelCls}>Article content language</span><select value={form.contentLanguage} onChange={(e) => setForm({ ...form, contentLanguage: e.target.value })} className={field}><option value="te">Telugu</option><option value="en">English</option></select></label>
                <label><span className={labelCls}>Website theme</span><select value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })} className={field}><option value="classic">Classic</option><option value="modern">Modern</option><option value="midnight">Midnight</option></select></label>
                <label><span className={labelCls}>Domain option</span><select value={form.domainMode} onChange={(e) => setForm({ ...form, domainMode: e.target.value as 'platform' | 'custom' })} className={field}><option value="platform">New platform subdomain</option><option value="custom">Connect existing domain</option></select></label>
                {form.domainMode === 'custom' ? <label className="sm:col-span-2"><span className={labelCls}>Custom domain</span><input value={form.customDomain} onChange={(e) => setForm({ ...form, customDomain: e.target.value.trim().toLowerCase() })} className={field} placeholder="news.example.com" /></label> : null}
              </div>
              <p className="mt-3 text-[11px] leading-5 text-white/40">The tenant dashboard default language is always English, independent of the public website and content language. Branding and DNS are completed in the wizard after the tenant is created.</p>
            </Panel>
            <button type="submit" disabled={busy === 'start'} className={primaryBtn + ' w-full'}>{busy === 'start' ? 'Creating tenant...' : 'Create tenant and continue →'}</button>
          </div>
        </form>
      </div>
    );
  }

  if (!status) return error ? <Notice error={error} /> : <Spinner label="Loading onboarding status..." />;

  return (
    <div>
      <PageTitle title={'Onboarding · ' + status.tenant.name} subtitle={'/' + status.tenant.slug + ' · ' + status.tenant.status + ' · dashboard default: English'} actions={<button onClick={resetWizard} className={subBtn}>+ New tenant</button>} />
      <Notice error={error} notice={notice} />
      <div className="grid gap-4 lg:grid-cols-[250px_1fr]">
        <Panel title="10-step wizard">
          <ol className="space-y-1">{status.steps.map((item) => (
            <li key={item.step}><button onClick={() => setStep(item.step)} className={'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs ' + (step === item.step ? 'bg-emerald-600/20 text-emerald-300' : 'text-white/60 hover:bg-white/5')}>
              <span className={'grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold ' + (item.done ? 'bg-emerald-500 text-[#07120c]' : 'bg-white/10')}>{item.done ? <Check size={12} /> : item.step}</span>
              <span className="leading-tight">{item.label}</span>
            </button></li>
          ))}</ol>
          <div className="mt-3 border-t border-white/10 pt-3 text-[11px] text-white/40">{status.steps.filter((s) => s.done).length} of 10 steps complete</div>
        </Panel>
        <Panel title={status.steps.find((s) => s.step === step)?.label ?? 'Step ' + step}>
          {step === 1 ? <div className="space-y-3 text-sm">
            <p><b>Newspaper:</b> {status.tenant.name} <span className="text-white/40">(/{status.tenant.slug})</span></p>
            <pre className="overflow-auto rounded bg-black/30 p-3 text-xs text-white/60">{JSON.stringify(status.tenant.business ?? {}, null, 2)}</pre>
            <div className="flex justify-end"><button onClick={() => setStep(2)} className={primaryBtn}>Next: owner account →</button></div>
          </div> : null}
          {step === 2 ? <div className="space-y-3 text-sm">
            {status.admin ? <div className="rounded border border-white/10 p-3"><p className="font-bold">{status.admin.name}</p><p className="text-xs text-white/50">{status.admin.email} · tenant_admin</p><p className="mt-2 text-xs text-white/40">The owner account was created with the temporary password from step 1. The dashboard opens in English by default.</p></div> : <p className="text-amber-300">No owner account found.</p>}
            <div className="flex justify-between"><button onClick={() => setStep(1)} className={subBtn}>← Back</button><button onClick={() => setStep(3)} className={primaryBtn}>Next: subscription plan →</button></div>
          </div> : null}
          {step === 3 ? <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <label><span className={labelCls}>Plan</span><select value={planCode} onChange={(e) => setPlanCode(e.target.value)} className={field}>{plans.map((p) => <option key={p.code} value={p.code}>{p.name} — {money(p.priceMonthly)}/month · {money(p.priceYearly)}/year</option>)}</select></label>
              <label><span className={labelCls}>Interval</span><select value={interval} onChange={(e) => setIntervalValue(e.target.value)} className={field}><option value="monthly">Monthly</option><option value="yearly">Annual (standard domain included)</option></select></label>
              <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={startTrial} onChange={(e) => setStartTrial(e.target.checked)} /> Start {plans.find((p) => p.code === planCode)?.trialDays ?? 14}-day free trial</label>
            </div>
            <p className="text-xs text-white/45">Current: {status.tenant.planCode} · {status.tenant.planInterval}{status.subscription ? ' · subscription ' + status.subscription.status : ''}. Starter is ₹500/month or ₹6,000/year with a standard domain included on annual billing.</p>
            <div className="flex justify-between"><button onClick={() => setStep(2)} className={subBtn}>← Back</button><button disabled={busy === 'plan'} onClick={savePlan} className={primaryBtn}>{busy === 'plan' ? 'Saving...' : 'Save plan and continue →'}</button></div>
          </div> : null}
          {step === 4 ? <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-2">
              <label><span className={labelCls}>Domain option</span><select value={domainMode} onChange={(e) => setDomainMode(e.target.value as 'platform' | 'custom')} className={field}><option value="platform">Platform subdomain ({status.tenant.slug})</option><option value="custom">Custom domain / alias</option></select></label>
              {domainMode === 'custom' ? <label className="min-w-56 flex-1"><span className={labelCls}>Domain</span><input value={customDomain} onChange={(e) => setCustomDomain(e.target.value.trim().toLowerCase())} className={field} placeholder="news.example.com" /></label> : null}
              {domainMode === 'custom' ? <label className="flex items-center gap-2 pb-2 text-xs"><input type="checkbox" checked={alias} onChange={(e) => setAlias(e.target.checked)} /> Alias</label> : null}
              <button onClick={addDomain} disabled={busy === 'domain'} className={primaryBtn}>{busy === 'domain' ? 'Adding...' : 'Add domain'}</button>
            </div>
            <DomainList domains={status.domains} />
            <div className="flex justify-between"><button onClick={() => setStep(3)} className={subBtn}>← Back</button><button onClick={() => setStep(5)} className={primaryBtn}>Next: logo and branding →</button></div>
          </div> : null}
          {step === 5 ? <form onSubmit={saveBranding} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={labelCls}>Newspaper display name</span><input required value={branding.siteName} onChange={(e) => setBranding({ ...branding, siteName: e.target.value })} className={field} /></label>
              <label><span className={labelCls}>Tagline</span><input value={branding.tagline} onChange={(e) => setBranding({ ...branding, tagline: e.target.value })} className={field} /></label>
              <label><span className={labelCls}>Primary colour</span><input type="color" value={branding.primaryColor} onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })} className={field + ' h-10'} /></label>
              <label><span className={labelCls}>Accent colour</span><input type="color" value={branding.accentColor} onChange={(e) => setBranding({ ...branding, accentColor: e.target.value })} className={field + ' h-10'} /></label>
              <label><span className={labelCls}>PWA short name</span><input maxLength={24} value={branding.pwaShortName} onChange={(e) => setBranding({ ...branding, pwaShortName: e.target.value })} className={field} /></label>
              <label><span className={labelCls}>Newspaper logo (PNG/JPG/WebP, max 8 MB)</span><input type="file" accept="image/png,image/jpeg,image/webp,image/avif" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadLogo(f); }} className="block w-full text-xs text-white/60 file:mr-3 file:rounded file:border-0 file:bg-emerald-500 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#07120c]" /></label>
            </div>
            {branding.logoUrl ? <div className="flex items-center gap-3 rounded border border-white/10 p-3"><img src={branding.logoUrl} alt="Newspaper logo preview" className="h-16 w-16 rounded bg-white object-contain p-1" /><div><p className="text-xs font-bold">Logo preview</p><p className="text-[11px] text-white/40">{branding.logoKey}</p></div></div> : <p className="text-xs text-white/40">No logo uploaded yet. {busy === 'logo' ? 'Uploading...' : ''}</p>}
            <div className="flex justify-between"><button type="button" onClick={() => setStep(4)} className={subBtn}>← Back</button><button type="submit" disabled={busy === 'branding'} className={primaryBtn}>{busy === 'branding' ? 'Saving...' : 'Save branding and continue →'}</button></div>
          </form> : null}
          {step === 6 ? <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={labelCls}>Public website default language</span><select value={language.publicLanguage} onChange={(e) => setLanguage({ ...language, publicLanguage: e.target.value })} className={field}><option value="te">Telugu</option><option value="en">English</option></select></label>
              <label><span className={labelCls}>Default article content language</span><select value={language.contentLanguage} onChange={(e) => setLanguage({ ...language, contentLanguage: e.target.value })} className={field}><option value="te">Telugu</option><option value="en">English</option></select></label>
            </div>
            <div className="rounded border border-emerald-400/20 bg-emerald-500/5 p-3 text-xs text-white/60"><Globe size={13} className="mr-1 inline text-emerald-400" /> A Telugu newspaper can publish Telugu news while its tenant dashboard opens in English. The tenant dashboard default language is enforced to English and staff can switch to తెలుగు individually.</div>
            <div className="flex justify-between"><button onClick={() => setStep(5)} className={subBtn}>← Back</button><button disabled={busy === 'language'} onClick={() => saveLanguage(7, false)} className={primaryBtn}>{busy === 'language' ? 'Saving...' : 'Save languages and continue →'}</button></div>
          </div> : null}
          {step === 7 ? <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {(['classic', 'modern', 'midnight'] as const).map((value) => <button key={value} type="button" onClick={() => setTheme(value)} className={'rounded-lg border p-4 text-left ' + (theme === value ? 'border-emerald-400 bg-emerald-500/10' : 'border-white/10 hover:bg-white/5')}><span className="block h-10 rounded" style={{ background: value === 'classic' ? '#b91c1c' : value === 'modern' ? '#0f766e' : '#334155' }} /><p className="mt-2 text-sm font-bold capitalize">{value}</p><p className="text-[11px] text-white/40">{value === 'classic' ? 'Traditional newspaper look' : value === 'modern' ? 'Clean, bold layout' : 'Dark reading theme'}</p></button>)}
            </div>
            <p className="text-xs text-white/45">Current theme: {theme}. This affects the public website only, not the dashboard.</p>
            <div className="flex justify-between"><button onClick={() => setStep(6)} className={subBtn}>← Back</button><button disabled={busy === 'language'} onClick={() => saveLanguage(8, true)} className={primaryBtn}>{busy === 'language' ? 'Saving...' : 'Save theme and continue →'}</button></div>
          </div> : null}
          {step === 8 ? <div className="space-y-4">
            {status.domains.length ? status.domains.map((dm) => <div key={dm.id} className="rounded border border-white/10 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">{dm.domain} <span className="ml-1 text-[10px] uppercase text-white/40">{dm.kind}</span></p><p className="text-xs text-white/45">Domain: {dm.status} · SSL: {dm.sslStatus}{dm.failureReason ? ' · ' + dm.failureReason : ''}</p></div><button onClick={() => verifyDomain(dm.id)} disabled={busy === 'verify-' + dm.id} className={primaryBtn}>{busy === 'verify-' + dm.id ? 'Verifying...' : dm.status === 'pending_dns' || dm.status === 'failed' ? 'Verify DNS and ownership' : 'Verify again'}</button></div>
              {dm.status === 'pending_dns' || dm.status === 'failed' ? <div className="mt-2 rounded bg-black/30 p-2 font-mono text-xs text-white/60">{dm.instructions.records.map((r) => <p key={r.type + r.name}>{r.type} {r.name} → {r.value}</p>)}</div> : null}
            </div>) : <p className="text-sm text-amber-300">Add a domain in step 4 first.</p>}
            {status.logs.length ? <LogList logs={status.logs.slice(0, 8)} /> : null}
            <div className="flex justify-between"><button onClick={() => setStep(7)} className={subBtn}>← Back</button><button onClick={() => setStep(9)} className={primaryBtn}>Next: hosting and SSL →</button></div>
          </div> : null}
          {step === 9 ? <div className="space-y-4">
            {status.domains.length ? status.domains.map((dm) => <div key={dm.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/10 p-3">
              <div><p className="font-bold">{dm.domain}</p><p className="text-xs text-white/45">Domain: {dm.status} · SSL: {dm.sslStatus} · kind: {dm.kind}</p></div>
              <button onClick={() => provisionDomain(dm.id)} disabled={busy === 'prov-' + dm.id} className={primaryBtn}>{busy === 'prov-' + dm.id ? 'Provisioning...' : dm.status === 'ssl_active' ? 'Refresh provisioning' : 'Provision hosting and SSL'}</button>
            </div>) : <p className="text-sm text-amber-300">Add a domain in step 4 first.</p>}
            <div className="rounded border border-white/10 bg-black/20 p-3 text-xs leading-5 text-white/50"><Lock size={13} className="mr-1 inline text-emerald-400" /> Hosting uses the shared multi-tenant deployment. Caddy On-Demand TLS asks <code>/api/public/domain/ask</code> before issuing a certificate; unknown, unverified, suspended or expired domains receive 403. In local development certificates are simulated when TLS is not reachable.</div>
            {status.logs.length ? <LogList logs={status.logs.slice(0, 8)} /> : null}
            <div className="flex justify-between"><button onClick={() => setStep(8)} className={subBtn}>← Back</button><button onClick={() => setStep(10)} className={primaryBtn}>Next: activate website →</button></div>
          </div> : null}
          {step === 10 ? <div className="space-y-4">
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <p><span className="text-white/40">Tenant:</span> {status.tenant.name} (/{status.tenant.slug})</p>
              <p><span className="text-white/40">Owner:</span> {status.admin?.email ?? '—'}</p>
              <p><span className="text-white/40">Plan:</span> {status.tenant.planCode} · {status.tenant.planInterval}</p>
              <p><span className="text-white/40">Public language / content:</span> {status.tenant.publicLanguage} / {status.tenant.contentLanguage}</p>
              <p><span className="text-white/40">Dashboard language:</span> {status.tenant.dashboardLanguage} (default English)</p>
              <p><span className="text-white/40">Primary domain:</span> {primaryDomain?.domain ?? '—'} ({primaryDomain?.status ?? 'none'}, SSL {primaryDomain?.sslStatus ?? 'none'})</p>
            </div>
            {status.tenant.onboardingCompleted || status.tenant.status === 'active' || activatedUrl ? <div className="rounded border border-emerald-400/30 bg-emerald-500/10 p-4"><p className="font-bold text-emerald-300">Website activated</p><p className="mt-1 text-sm text-white/70">Live at <a href={activatedUrl || status.tenant.primaryDomain ? 'https://' + (status.tenant.primaryDomain ?? '') : '#'} target="_blank" rel="noreferrer" className="text-emerald-300 underline">{activatedUrl || 'https://' + (status.tenant.primaryDomain ?? '')}</a></p><div className="mt-3 flex flex-wrap gap-2"><Link href="/superadmin/tenants" className={subBtn}>Go to tenants</Link><button onClick={resetWizard} className={subBtn}>Start another onboarding</button></div></div>
              : <><p className="text-xs text-white/45">{readyToActivate ? 'Domain verified. Activation makes the newspaper publicly reachable and keeps the English dashboard default.' : 'Verify the domain in step 8 and provision hosting and SSL in step 9 before activation.'}</p>
                <button onClick={activate} disabled={busy === 'activate' || !readyToActivate} className={primaryBtn}><Rocket size={14} className="mr-1 inline" />{busy === 'activate' ? 'Activating...' : 'Activate newspaper website'}</button></>}
            <div className="flex justify-between"><button onClick={() => setStep(9)} className={subBtn}>← Back</button></div>
          </div> : null}
        </Panel>
      </div>
    </div>
  );
}

function DomainList({ domains }: { domains: DomainRow[] }) {
  if (!domains.length) return <p className="text-sm text-white/40">No domains yet.</p>;
  return <div className="space-y-2">{domains.map((dm) => <div key={dm.id} className="rounded border border-white/10 p-3 text-sm">
    <p className="font-bold">{dm.domain} {dm.isPrimary ? <span className="ml-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">PRIMARY</span> : null}</p>
    <p className="text-xs text-white/45">{dm.kind} · domain {dm.status} · SSL {dm.sslStatus}</p>
    {dm.status === 'pending_dns' || dm.status === 'failed' ? <div className="mt-2 rounded bg-black/30 p-2 font-mono text-xs text-white/60">{dm.instructions.records.map((r) => <p key={r.type + r.name}>{r.type} {r.name} → {r.value}</p>)}</div> : null}
  </div>)}</div>;
}

function LogList({ logs }: { logs: LogRow[] }) {
  return <div><p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-white/40">Provisioning logs</p><ul className="max-h-48 space-y-1 overflow-y-auto text-[11px]">{logs.map((log) => <li key={log.id} className="flex gap-2 rounded bg-black/20 px-2 py-1"><span className={log.status === 'failed' ? 'text-red-300' : log.status === 'success' ? 'text-emerald-300' : 'text-white/40'}>{log.status}</span><span className="text-white/60">{log.action}: {log.message ?? ''}</span><span className="ml-auto whitespace-nowrap text-white/30">{new Date(log.createdAt).toLocaleTimeString('en-IN')}</span></li>)}</ul></div>;
}
