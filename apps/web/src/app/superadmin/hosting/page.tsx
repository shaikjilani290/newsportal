'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Metric, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { Spinner } from '@/components/admin/ui';

interface HostingData {
  hosting: { hostname: string; platform: string; release: string; node: string; cpuCount: number; load1: number; load5: number; load15: number; memTotalBytes: number; memUsedBytes: number; memFreeBytes: number; diskTotalBytes: number; diskUsedBytes: number; diskFreeBytes: number; uptimeSeconds: number; processUptimeSeconds: number };
  storage: { driver: string; totalUsedBytes: number; totalQuotaBytes: number; tenants: Array<{ id: string; name: string; slug: string; status: string; planCode: string; usedBytes: number; extraStorageGb: number; quotaBytes: number; extraStoragePrice: number; domains: number }> };
  provisioning: { provider: string; caddyAskUrl: string; failedLogs: Array<{ id: string; tenantId: string; domainId: string | null; action: string; status: string; message: string | null; createdAt: string }>; failedJobs: number };
}
const bytes = (value: number) => value > 1073741824 ? (value / 1073741824).toFixed(2) + ' GB' : value > 1048576 ? (value / 1048576).toFixed(1) + ' MB' : Math.round(value / 1024) + ' KB';
const pct = (used: number, total: number) => total > 0 ? Math.round((used / total) * 100) : 0;
const bar = (used: number, total: number) => { const p = pct(used, total); return <div className="mt-1 h-2 overflow-hidden rounded bg-white/10"><div className={'h-full rounded ' + (p > 90 ? 'bg-red-400' : p > 70 ? 'bg-amber-400' : 'bg-emerald-400')} style={{ width: Math.min(100, p) + '%' }} /></div>; };

export default function SuperadminHostingPage() {
  const [data, setData] = useState<HostingData | null>(null);
  const [error, setError] = useState('');
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  async function load() { try { setData(await api<HostingData>('/superadmin/hosting')); } catch (e) { setError(e instanceof Error ? e.message : 'Could not load hosting data'); } }
  useEffect(() => { load(); }, []);
  async function addStorage(tenantId: string, name: string) {
    const gb = Number(extra[tenantId] ?? 5);
    if (!gb || gb < 1) { setError('Enter at least 1 GB'); return; }
    if (!window.confirm('Add ' + gb + ' GB extra storage to ' + name + '?')) return;
    setBusy(tenantId); setError(''); setNotice('');
    try { await api('/superadmin/tenants/' + tenantId + '/storage', { method: 'POST', body: JSON.stringify({ extraStorageGb: gb }) }); setNotice('Storage added for ' + name + '.'); setExtra({ ...extra, [tenantId]: '' }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not add storage'); } finally { setBusy(''); }
  }
  if (!data) return error ? <Notice error={error} /> : <Spinner label="Loading hosting metrics..." />;
  const h = data.hosting;
  return (
    <div>
      <PageTitle title="Hosting & storage" subtitle="Resource usage of this server and storage consumption of every tenant on the shared deployment." />
      <Notice error={error} notice={notice} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Memory" value={bytes(h.memUsedBytes)} hint={pct(h.memUsedBytes, h.memTotalBytes) + '% of ' + bytes(h.memTotalBytes)} tone={pct(h.memUsedBytes, h.memTotalBytes) > 90 ? 'bad' : pct(h.memUsedBytes, h.memTotalBytes) > 75 ? 'warn' : 'good'} />
        <Metric label="Disk" value={bytes(h.diskUsedBytes)} hint={pct(h.diskUsedBytes, h.diskTotalBytes) + '% of ' + bytes(h.diskTotalBytes)} tone={pct(h.diskUsedBytes, h.diskTotalBytes) > 90 ? 'bad' : pct(h.diskUsedBytes, h.diskTotalBytes) > 75 ? 'warn' : 'good'} />
        <Metric label="Load average (1 / 5 / 15m)" value={h.load1 + ' / ' + h.load5 + ' / ' + h.load15} hint={h.cpuCount + ' CPUs · ' + h.hostname} />
        <Metric label="Storage used / quota" value={bytes(data.storage.totalUsedBytes)} hint={pct(data.storage.totalUsedBytes, data.storage.totalQuotaBytes) + '% of ' + bytes(data.storage.totalQuotaBytes) + ' · driver: ' + data.storage.driver} />
      </div>
      <Panel title="Hosting runtime" className="mt-4">
        <dl className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {[['Hostname', h.hostname], ['Platform', h.platform + ' ' + h.release], ['Node.js', h.node], ['CPUs', String(h.cpuCount)], ['System uptime', Math.floor(h.uptimeSeconds / 3600) + ' h'], ['API process uptime', Math.floor(h.processUptimeSeconds / 60) + ' min'], ['Provisioning provider', data.provisioning.provider], ['Caddy ask URL', data.provisioning.caddyAskUrl], ['Failed provisioning jobs', String(data.provisioning.failedJobs)]].map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-white/5 pb-1.5"><dt className="text-white/45">{label}</dt><dd className="truncate font-semibold">{value}</dd></div>)}
        </dl>
        <div className="mt-4"><p className="mb-1 text-xs text-white/45">Memory usage</p>{bar(h.memUsedBytes, h.memTotalBytes)}<p className="mt-3 mb-1 text-xs text-white/45">Disk usage</p>{bar(h.diskUsedBytes, h.diskTotalBytes)}</div>
      </Panel>
      <Panel title="Storage usage per tenant" className="mt-4">
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="text-[10px] uppercase tracking-wider text-white/40"><tr><th className="px-3 py-2 first:pl-0">Tenant</th><th className="px-3 py-2">Plan</th><th className="px-3 py-2">Used</th><th className="px-3 py-2">Quota</th><th className="px-3 py-2">Usage</th><th className="px-3 py-2">Extra (GB)</th><th className="px-3 py-2 text-right">Add storage</th></tr></thead><tbody className="divide-y divide-white/10">
          {data.storage.tenants.map((t) => <tr key={t.id}><td className="py-3 pr-3"><p className="font-bold">{t.name}</p><p className="text-[11px] text-white/40">/{t.slug} · {t.status} · {t.domains} domains</p></td><td className="px-3 py-3 text-xs uppercase">{t.planCode}</td><td className="px-3 py-3 text-xs">{bytes(t.usedBytes)}</td><td className="px-3 py-3 text-xs">{bytes(t.quotaBytes)}</td><td className="w-40 px-3 py-3 text-xs">{pct(t.usedBytes, t.quotaBytes)}% {bar(t.usedBytes, t.quotaBytes)}</td><td className="px-3 py-3 text-xs">{t.extraStorageGb}</td><td className="px-3 py-3"><div className="flex justify-end gap-1"><input type="number" min={1} max={1000} placeholder="GB" value={extra[t.id] ?? ''} onChange={(e) => setExtra({ ...extra, [t.id]: e.target.value })} className="w-16 rounded border border-white/15 bg-[#0f1115] px-2 py-1 text-xs" /><button disabled={busy === t.id} onClick={() => addStorage(t.id, t.name)} className="rounded border border-white/15 px-2 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40">Add</button></div></td></tr>)}
          {!data.storage.tenants.length ? <tr><td colSpan={7} className="py-8 text-center text-sm text-white/40">No tenants yet.</td></tr> : null}
        </tbody></table></div>
      </Panel>
      <Panel title="Failed provisioning logs" className="mt-4">
        {data.provisioning.failedLogs.length ? <ul className="space-y-1 text-xs">{data.provisioning.failedLogs.map((log) => <li key={log.id} className="flex flex-wrap gap-2 rounded bg-black/25 px-2 py-1.5"><span className="text-white/35">{new Date(log.createdAt).toLocaleString('en-IN')}</span><span className="font-mono text-red-300">{log.action}</span><span className="text-white/60">{log.message ?? 'No message'}</span></li>)}</ul> : <p className="text-xs text-white/40">No failed provisioning logs.</p>}
      </Panel>
    </div>
  );
}
