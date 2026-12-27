'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { DarkTable, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { Modal, StatusBadge } from '@/components/admin/ui';

interface DomainRow {
  id: string; tenantId: string; tenantName: string; tenantSlug: string; tenantStatus: string; domain: string; kind: string; isPrimary: boolean;
  status: string; provider: string; sslStatus: string; sslIssuedAt: string | null; sslExpiresAt: string | null; sslRenewedAt: string | null; sslExpiringSoon: boolean;
  expiresAt: string | null; expiringSoon: boolean; renewedAt: string | null; autoRenew: boolean; suspendedAt: string | null; suspensionReason: string | null;
  provisionAttempts: number; failureReason: string | null; lastError: string | null; verificationToken: string; createdAt: string;
  instructions: { records: Array<{ type: string; name: string; value: string }> };
}
interface LogRow { id: string; domainId: string | null; action: string; status: string; message: string | null; createdAt: string }
interface TenantOption { id: string; name: string; slug: string }
const date = (value: string | null) => value ? new Date(value).toLocaleDateString('en-IN') : '—';
const btn = 'rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40';
const field = 'w-full rounded border border-line px-3 py-2 text-sm text-neutral-900';

export default function SuperadminDomainsPage() {
  const [items, setItems] = useState<DomainRow[]>([]);
  const [tenants, setTenants] = useState<TenantOption[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [sslStatus, setSslStatus] = useState('');
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  const [detail, setDetail] = useState<{ domain: DomainRow; logs: LogRow[] } | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [tenantId, setTenantId] = useState(''); const [domain, setDomain] = useState(''); const [alias, setAlias] = useState(false);

  const load = useCallback(async () => {
    try {
      const query = new URLSearchParams();
      if (q.trim()) query.set('q', q.trim());
      if (status) query.set('status', status);
      if (sslStatus) query.set('sslStatus', sslStatus);
      const [rows, logRows] = await Promise.all([
        api<DomainRow[]>('/superadmin/domains?' + query.toString()),
        api<LogRow[]>('/superadmin/provisioning-logs?limit=40'),
      ]);
      setItems(rows); setLogs(logRows);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load domains'); }
  }, [q, status, sslStatus]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api<{ items: TenantOption[] }>('/superadmin/tenants?pageSize=100').then((r) => setTenants(r.items)).catch(() => undefined); }, []);

  async function post(id: string, path: string, body?: Record<string, unknown>, confirmText?: string, label = 'Action') {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(id + path); setError(''); setNotice('');
    try { await api('/superadmin/domains/' + id + '/' + path, { method: 'POST', body: JSON.stringify(body ?? {}) }); setNotice(label + ' completed.'); await load(); if (detail?.domain.id === id) await openDetail(id); }
    catch (e) { setError(e instanceof Error ? e.message : label + ' failed'); } finally { setBusy(''); }
  }
  async function openDetail(id: string) {
    try { setDetail(await api<{ domain: DomainRow; logs: LogRow[] }>('/superadmin/domains/' + id)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load the domain'); }
  }
  async function createDomain(event: React.FormEvent) {
    event.preventDefault(); setBusy('create'); setError('');
    try { await api('/superadmin/domains', { method: 'POST', body: JSON.stringify({ tenantId, domain, alias }) }); setShowAdd(false); setDomain(''); setAlias(false); setNotice('Domain added for the tenant.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not add the domain'); } finally { setBusy(''); }
  }
  async function remove(id: string) {
    if (!window.confirm('Delete this domain assignment? Certificates for it are revoked.')) return;
    setBusy(id + 'delete'); setError('');
    try { await api('/superadmin/domains/' + id, { method: 'DELETE' }); setNotice('Domain removed.'); await load(); if (detail?.domain.id === id) setDetail(null); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not remove the domain'); } finally { setBusy(''); }
  }

  return (
    <div>
      <PageTitle title="Domain management" subtitle="Every custom domain, alias and platform subdomain is unique and resolved by host. Provisioning runs without per-tenant VPS edits." actions={<button onClick={() => setShowAdd(true)} className="rounded bg-emerald-500 px-4 py-2 text-sm font-bold text-[#07120c]">Add domain</button>} />
      <Notice error={error} notice={notice} />
      <Panel>
        <div className="mb-4 flex flex-wrap gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Domain, tenant or slug" className="min-w-52 flex-1 rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm outline-none placeholder:text-white/30" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm"><option value="">All domain statuses</option><option value="pending_dns">Pending DNS</option><option value="verified">Verified</option><option value="provisioning">Provisioning</option><option value="ssl_active">SSL active</option><option value="failed">Failed</option><option value="suspended">Suspended</option><option value="expired">Expired</option></select>
          <select value={sslStatus} onChange={(e) => setSslStatus(e.target.value)} className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm"><option value="">All SSL statuses</option><option value="none">None</option><option value="pending">Pending</option><option value="issued">Issued</option><option value="failed">Failed</option><option value="expired">Expired</option></select>
        </div>
        <DarkTable head={['Domain', 'Kind', 'Tenant', 'Domain status', 'SSL', 'Expires', 'Attempts', 'Actions']} empty={!items.length}>
          {items.map((d) => <tr key={d.id} className="align-top hover:bg-white/[0.02]">
            <td className="py-3 pr-3"><button onClick={() => openDetail(d.id)} className="font-bold text-emerald-300 hover:underline">{d.domain}</button>{d.isPrimary ? <span className="ml-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">PRIMARY</span> : null}{d.expiringSoon ? <span className="ml-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">EXPIRING</span> : null}<p className="text-[10px] text-white/35">added {date(d.createdAt)}</p></td>
            <td className="px-3 py-3 text-xs capitalize">{d.kind}</td>
            <td className="px-3 py-3 text-xs"><p className="font-medium">{d.tenantName}</p><p className="text-white/35">/{d.tenantSlug} · {d.tenantStatus}</p></td>
            <td className="px-3 py-3"><StatusBadge status={d.status} />{d.failureReason ? <p className="mt-1 max-w-[180px] text-[10px] text-red-300">{d.failureReason}</p> : null}</td>
            <td className="px-3 py-3 text-xs"><StatusBadge status={d.sslStatus} />{d.sslExpiresAt ? <p className={d.sslExpiringSoon ? 'mt-1 text-[10px] text-amber-300' : 'mt-1 text-[10px] text-white/40'}>expires {date(d.sslExpiresAt)}</p> : null}</td>
            <td className="px-3 py-3 text-xs">{date(d.expiresAt)}{d.autoRenew ? <span className="block text-[10px] text-white/35">auto-renew</span> : null}</td>
            <td className="px-3 py-3 text-xs">{d.provisionAttempts}</td>
            <td className="px-3 py-3"><div className="flex flex-wrap justify-end gap-1">
              {d.status === 'pending_dns' || d.status === 'failed' ? <button disabled={busy === d.id + 'verify'} onClick={() => post(d.id, 'verify', {}, undefined, 'Verification')} className={btn}>Verify</button> : null}
              {['verified', 'provisioning', 'failed'].includes(d.status) ? <button disabled={busy === d.id + 'provision'} onClick={() => post(d.id, 'provision', {}, undefined, 'Provisioning')} className={btn}>Provision</button> : null}
              {d.status === 'failed' ? <button disabled={busy === d.id + 'retry'} onClick={() => post(d.id, 'retry', {}, undefined, 'Retry')} className={btn}>Retry</button> : null}
              {d.sslStatus === 'issued' ? <button disabled={busy === d.id + 'renew-ssl'} onClick={() => post(d.id, 'renew-ssl', {}, 'Renew the SSL certificate for ' + d.domain + '?', 'SSL renewal')} className={btn}>Renew SSL</button> : null}
              {d.sslStatus === 'issued' ? <button disabled={busy === d.id + 'refresh-ssl'} onClick={() => post(d.id, 'refresh-ssl', {}, undefined, 'SSL refresh')} className={btn}>Refresh SSL</button> : null}
              <button disabled={busy === d.id + 'renew'} onClick={() => { const years = Number(window.prompt('Renew domain for how many years?', '1')); if (!years || years < 1 || years > 5) return; void post(d.id, 'renew', { years }, 'Create a renewal invoice and extend ' + d.domain + '?', 'Domain renewal'); }} className={btn}>Renew domain</button>
              {d.status === 'suspended' ? <button disabled={busy === d.id + 'reactivate'} onClick={() => post(d.id, 'reactivate', {}, undefined, 'Reactivation')} className={btn + ' text-emerald-300'}>Reactivate</button> : d.status !== 'pending_dns' ? <button disabled={busy === d.id + 'suspend'} onClick={() => { const reason = window.prompt('Reason for suspending ' + d.domain + '?', 'Suspended by platform administrator'); if (!reason) return; void post(d.id, 'suspend', { reason }, undefined, 'Suspension'); }} className={btn + ' text-amber-300'}>Suspend</button> : null}
              {!d.isPrimary && ['verified', 'provisioning', 'ssl_active'].includes(d.status) ? <button disabled={busy === d.id + 'primary'} onClick={() => post(d.id, 'primary', {}, undefined, 'Primary domain change')} className={btn}>Make primary</button> : null}
              <button disabled={busy === d.id + 'delete'} onClick={() => remove(d.id)} className={btn + ' text-red-300'}>Delete</button>
            </div></td>
          </tr>)}
        </DarkTable>
      </Panel>

      <Panel title="Recent provisioning logs" className="mt-4">
        {logs.length ? <div className="max-h-72 overflow-y-auto"><table className="w-full text-left text-xs"><thead className="text-[10px] uppercase text-white/40"><tr><th className="py-1 pr-3">Time</th><th className="px-3 py-1">Action</th><th className="px-3 py-1">Status</th><th className="px-3 py-1">Message</th></tr></thead><tbody className="divide-y divide-white/5">{logs.map((log) => <tr key={log.id}><td className="whitespace-nowrap py-1.5 pr-3 text-white/40">{new Date(log.createdAt).toLocaleString('en-IN')}</td><td className="px-3 py-1.5 font-mono">{log.action}</td><td className={'px-3 py-1.5 ' + (log.status === 'failed' ? 'text-red-300' : log.status === 'success' ? 'text-emerald-300' : 'text-white/50')}>{log.status}</td><td className="px-3 py-1.5 text-white/60">{log.message ?? '—'}</td></tr>)}</tbody></table></div> : <p className="text-xs text-white/40">No provisioning logs yet.</p>}
      </Panel>

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add a domain to a tenant">
        <form onSubmit={createDomain} className="space-y-3">
          <label className="block"><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Tenant</span><select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className={field} required><option value="">Choose tenant</option>{tenants.map((t) => <option key={t.id} value={t.id}>{t.name} (/{t.slug})</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-[11px] font-bold uppercase text-neutral-500">Domain</span><input value={domain} onChange={(e) => setDomain(e.target.value.toLowerCase())} placeholder="news.example.com" className={field} required /></label>
          <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={alias} onChange={(e) => setAlias(e.target.checked)} /> Save as alias</label>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowAdd(false)} className="rounded border border-line px-4 py-2 text-sm">Cancel</button><button disabled={busy === 'create'} className="rounded bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Add domain</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail ? 'Domain details · ' + detail.domain.domain : 'Domain details'} wide>
        {detail ? <div className="space-y-3 text-sm text-neutral-800">
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            <p><b>Tenant:</b> {detail.domain.tenantName} (/{detail.domain.tenantSlug})</p>
            <p><b>Kind:</b> {detail.domain.kind} {detail.domain.isPrimary ? '(primary)' : ''}</p>
            <p><b>Status:</b> {detail.domain.status} · <b>SSL:</b> {detail.domain.sslStatus} ({detail.domain.provider})</p>
            <p><b>SSL issued / expires / renewed:</b> {date(detail.domain.sslIssuedAt)} / {date(detail.domain.sslExpiresAt)} / {date(detail.domain.sslRenewedAt)}</p>
            <p><b>Domain expires / renewed:</b> {date(detail.domain.expiresAt)} / {date(detail.domain.renewedAt)}</p>
            <p><b>Attempts:</b> {detail.domain.provisionAttempts} · <b>Last error:</b> {detail.domain.lastError ?? '—'}</p>
            <p><b>Suspended:</b> {detail.domain.suspendedAt ? date(detail.domain.suspendedAt) + ' · ' + (detail.domain.suspensionReason ?? '') : '—'}</p>
            <p><b>Verification token:</b> <code>{detail.domain.verificationToken}</code></p>
          </div>
          <div className="rounded bg-neutral-100 p-3 font-mono text-xs">{detail.domain.instructions.records.map((r) => <p key={r.type + r.name}>{r.type} {r.name} → {r.value}</p>)}</div>
          <div><p className="mb-1 text-xs font-bold uppercase text-neutral-500">Provisioning logs</p><ul className="max-h-56 space-y-1 overflow-y-auto text-[11px]">{detail.logs.map((log) => <li key={log.id} className="flex gap-2 rounded bg-neutral-50 px-2 py-1"><span className="text-neutral-400">{new Date(log.createdAt).toLocaleString('en-IN')}</span><span className="font-mono">{log.action}</span><span className={log.status === 'failed' ? 'text-red-700' : log.status === 'success' ? 'text-green-700' : 'text-neutral-500'}>{log.status}</span><span>{log.message}</span></li>)}</ul></div>
          <div className="flex justify-end"><button onClick={() => setDetail(null)} className="rounded border border-line px-4 py-2 text-sm">Close</button></div>
        </div> : null}
      </Modal>
    </div>
  );
}
