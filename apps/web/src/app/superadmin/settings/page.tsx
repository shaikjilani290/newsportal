'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { Spinner } from '@/components/admin/ui';

interface PlatformSettings {
  superAdminLanguage: string; defaultDashboardLanguage: string; defaultPublicLanguage: string; defaultContentLanguage: string;
  supportEmail: string; domainAutoRenew: boolean; invoicePrefix: string; gstPercent: number; sslRenewBeforeDays: number;
  provisioningMode?: string; platformDomain?: string; platformHost?: string; caddyAskUrl?: string; storageDriver?: string; supportedLanguages?: string[];
}
const field = 'w-full rounded border border-line px-3 py-2 text-sm text-neutral-900';
const labelCls = 'mb-1 block text-[11px] font-bold uppercase text-neutral-500';
const b = 'rounded px-4 py-2 text-sm font-bold disabled:opacity-50';

export default function SuperadminSettingsPage() {
  const [data, setData] = useState<PlatformSettings | null>(null);
  const [form, setForm] = useState({ defaultDashboardLanguage: 'en', defaultPublicLanguage: 'te', defaultContentLanguage: 'te', supportEmail: '', domainAutoRenew: true, invoicePrefix: 'NP', gstPercent: 18, sslRenewBeforeDays: 30 });
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [saving, setSaving] = useState(false);
  useEffect(() => {
    api<PlatformSettings>('/superadmin/settings').then((value) => {
      setData(value);
      setForm({ defaultDashboardLanguage: value.defaultDashboardLanguage ?? 'en', defaultPublicLanguage: value.defaultPublicLanguage ?? 'te', defaultContentLanguage: value.defaultContentLanguage ?? 'te', supportEmail: value.supportEmail ?? '', domainAutoRenew: Boolean(value.domainAutoRenew), invoicePrefix: value.invoicePrefix ?? 'NP', gstPercent: Number(value.gstPercent ?? 18), sslRenewBeforeDays: Number(value.sslRenewBeforeDays ?? 30) });
    }).catch((e) => setError(e instanceof Error ? e.message : 'Could not load platform settings'));
  }, []);
  async function save(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try { const updated = await api<PlatformSettings>('/superadmin/settings', { method: 'PATCH', body: JSON.stringify(form) }); setData((current) => ({ ...(current ?? {} as PlatformSettings), ...updated })); setNotice('Platform settings saved.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save settings'); } finally { setSaving(false); }
  }
  if (!data) return error ? <Notice error={error} /> : <Spinner label="Loading platform settings..." />;
  return (
    <div>
      <PageTitle title="Platform settings" subtitle="Defaults for new tenants, invoicing, renewals and platform support. The Super Admin interface language is fixed to English and never follows a tenant's website language." />
      <Notice error={error} notice={notice} />
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Panel title="Defaults and billing">
          <form onSubmit={save} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={labelCls}>Super Admin language</span><select disabled value="en" className={field + ' bg-neutral-100'}><option value="en">English (fixed)</option></select></label>
              <label><span className={labelCls}>Default tenant dashboard language</span><select value={form.defaultDashboardLanguage} onChange={(e) => setForm({ ...form, defaultDashboardLanguage: e.target.value })} className={field}><option value="en">English</option><option value="te">Telugu</option></select></label>
              <label><span className={labelCls}>Default public website language</span><select value={form.defaultPublicLanguage} onChange={(e) => setForm({ ...form, defaultPublicLanguage: e.target.value })} className={field}><option value="te">Telugu</option><option value="en">English</option></select></label>
              <label><span className={labelCls}>Default article content language</span><select value={form.defaultContentLanguage} onChange={(e) => setForm({ ...form, defaultContentLanguage: e.target.value })} className={field}><option value="te">Telugu</option><option value="en">English</option></select></label>
              <label><span className={labelCls}>Support email</span><input type="email" required value={form.supportEmail} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} className={field} /></label>
              <label><span className={labelCls}>Invoice prefix</span><input required pattern="[A-Z0-9-]+" value={form.invoicePrefix} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })} className={field} /></label>
              <label><span className={labelCls}>GST percent</span><input type="number" min={0} max={50} value={form.gstPercent} onChange={(e) => setForm({ ...form, gstPercent: Number(e.target.value) })} className={field} /></label>
              <label><span className={labelCls}>SSL renew before (days)</span><input type="number" min={1} max={90} value={form.sslRenewBeforeDays} onChange={(e) => setForm({ ...form, sslRenewBeforeDays: Number(e.target.value) })} className={field} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={form.domainAutoRenew} onChange={(e) => setForm({ ...form, domainAutoRenew: e.target.checked })} /> Renew domains automatically when an invoice is paid</label>
            <button type="submit" disabled={saving} className={b + ' bg-brand text-white'}>{saving ? 'Saving...' : 'Save settings'}</button>
          </form>
        </Panel>
        <div className="space-y-4">
          <Panel title="Runtime configuration (read-only)">
            <dl className="space-y-2 text-xs">
              {[['Provisioning mode', data.provisioningMode ?? '—'], ['Platform domain', data.platformDomain ?? '—'], ['Platform host', data.platformHost ?? '—'], ['Caddy ask URL', data.caddyAskUrl ?? '—'], ['Storage driver', data.storageDriver ?? '—'], ['Supported dashboard languages', (data.supportedLanguages ?? []).join(', ') || '—'], ['Super Admin language', data.superAdminLanguage]].map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-white/5 pb-1.5"><dt className="text-white/45">{label}</dt><dd className="truncate font-semibold">{value}</dd></div>)}
            </dl>
          </Panel>
          <Panel title="Language separation">
            <ul className="list-disc space-y-1 pl-5 text-xs leading-6 text-white/55">
              <li>Super Admin interface: always English.</li>
              <li>Tenant dashboard default: English for new tenants and staff; staff can choose తెలుగు and the choice is saved per user.</li>
              <li>Public website language and article content language are per-tenant settings.</li>
              <li>Reader language is a separate reader preference (default Telugu).</li>
              <li>New languages are added by extending the shared language registries and dictionary files.</li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
