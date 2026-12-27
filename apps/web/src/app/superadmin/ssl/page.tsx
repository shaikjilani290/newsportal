'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { DarkTable, Metric, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { StatusBadge } from '@/components/admin/ui';

interface SslRow {
  id: string; domain: string; tenantId: string; tenantName: string; tenantSlug: string; kind: string; status: string; sslStatus: string; provider: string;
  sslIssuedAt: string | null; sslExpiresAt: string | null; sslRenewedAt: string | null; sslExpiringSoon: boolean; failureReason: string | null; provisionAttempts: number; expiresAt: string | null;
}
const date = (value: string | null) => value ? new Date(value).toLocaleDateString('en-IN') : '—';
const btn = 'rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40';

export default function SuperadminSslPage() {
  const [items, setItems] = useState<SslRow[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    try { setItems(await api<SslRow[]>('/superadmin/ssl' + (status ? '?status=' + status : ''))); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load SSL certificates'); }
  }, [status]);
  useEffect(() => { load(); }, [load]);
  async function act(id: string, action: 'refresh-ssl' | 'renew-ssl') {
    if (!window.confirm((action === 'renew-ssl' ? 'Renew' : 'Refresh') + ' the SSL certificate status for this domain?')) return;
    setBusy(id + action); setError(''); setNotice('');
    try { await api('/superadmin/domains/' + id + '/' + action, { method: 'POST', body: '{}' }); setNotice(action === 'renew-ssl' ? 'Certificate renewal requested.' : 'Certificate status refreshed.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'SSL action failed'); } finally { setBusy(''); }
  }
  const issued = items.filter((i) => i.sslStatus === 'issued').length;
  const pending = items.filter((i) => i.sslStatus === 'pending').length;
  const failed = items.filter((i) => i.sslStatus === 'failed').length;
  const expiring = items.filter((i) => i.sslExpiringSoon).length;
  return (
    <div>
      <PageTitle title="SSL certificate management" subtitle="Automatic certificates through Caddy On-Demand TLS. Certificates are only authorized for active, verified domains." />
      <Notice error={error} notice={notice} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Issued" value={issued} tone="good" />
        <Metric label="Pending" value={pending} tone={pending ? 'warn' : undefined} />
        <Metric label="Failed" value={failed} tone={failed ? 'bad' : 'good'} />
        <Metric label="Expiring in 30 days" value={expiring} tone={expiring ? 'warn' : 'good'} />
      </div>
      <Panel>
        <div className="mb-3"><select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm"><option value="">All certificates</option><option value="issued">Issued</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="none">None</option><option value="expired">Expired</option></select></div>
        <DarkTable head={['Domain', 'Tenant', 'Domain status', 'SSL status', 'Issued', 'Expires', 'Renewed', 'Attempts', 'Actions']} empty={!items.length}>
          {items.map((row) => <tr key={row.id} className="hover:bg-white/[0.02]">
            <td className="py-3 pr-3"><p className="font-bold">{row.domain}</p><p className="text-[10px] capitalize text-white/35">{row.kind} · {row.provider}</p></td>
            <td className="px-3 py-3 text-xs">{row.tenantName}<p className="text-white/35">/{row.tenantSlug}</p></td>
            <td className="px-3 py-3"><StatusBadge status={row.status} /></td>
            <td className="px-3 py-3"><StatusBadge status={row.sslStatus} />{row.sslExpiringSoon ? <span className="ml-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">RENEW SOON</span> : null}{row.failureReason ? <p className="mt-1 max-w-[180px] text-[10px] text-red-300">{row.failureReason}</p> : null}</td>
            <td className="px-3 py-3 text-xs">{date(row.sslIssuedAt)}</td>
            <td className="px-3 py-3 text-xs">{date(row.sslExpiresAt)}</td>
            <td className="px-3 py-3 text-xs">{date(row.sslRenewedAt)}</td>
            <td className="px-3 py-3 text-xs">{row.provisionAttempts}</td>
            <td className="px-3 py-3"><div className="flex flex-wrap justify-end gap-1">
              <button disabled={busy === row.id + 'refresh-ssl'} onClick={() => act(row.id, 'refresh-ssl')} className={btn}>Refresh</button>
              <button disabled={busy === row.id + 'renew-ssl' || row.sslStatus !== 'issued'} onClick={() => act(row.id, 'renew-ssl')} className={btn}>Renew</button>
            </div></td>
          </tr>)}
        </DarkTable>
      </Panel>
      <Panel title="How automatic SSL works" className="mt-4">
        <ul className="list-disc space-y-1 pl-5 text-xs leading-6 text-white/55">
          <li>Caddy sends an on-demand TLS permission request to <code>/api/public/domain/ask?domain=…</code> before issuing a certificate.</li>
          <li>The API returns 200 only when the domain is globally registered, owned by an active tenant, verified, not suspended and not expired. Everything else receives 403.</li>
          <li>Renewals are tracked by the hourly lifecycle job; certificates expiring within the configured window are flagged and refreshed.</li>
          <li>The public API never runs shell or root commands and validates every domain name strictly.</li>
        </ul>
      </Panel>
    </div>
  );
}
