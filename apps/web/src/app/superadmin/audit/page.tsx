'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { DarkTable, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';

interface AuditRow { id: string; tenantId: string | null; actorId: string | null; actorType: string | null; action: string; entityType: string | null; entityId: string | null; meta: Record<string, unknown> | null; createdAt: string }
interface Payload { items: AuditRow[]; total: number; page: number }
const btn = 'rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40';

export default function SuperadminAuditPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [action, setAction] = useState(''); const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { const query = new URLSearchParams({ page: String(page) }); if (action.trim()) query.set('action', action.trim()); setData(await api<Payload>('/superadmin/audit?' + query.toString())); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load audit log'); }
  }, [action, page]);
  useEffect(() => { load(); }, [load]);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / 50)) : 1;
  return (
    <div>
      <PageTitle title="Audit log" subtitle="Every platform action: tenant lifecycle, plan changes, domains, SSL, invoices, onboarding, settings and staff support actions." />
      <Notice error={error} />
      <Panel>
        <div className="mb-3 flex flex-wrap gap-2"><input value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} placeholder="Filter by action, e.g. platform.tenant" className="min-w-56 flex-1 rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm outline-none placeholder:text-white/30" /><span className="self-center text-xs text-white/40">{data?.total ?? 0} entries</span></div>
        <DarkTable head={['Time', 'Action', 'Entity', 'Tenant', 'Actor', 'Details']} empty={Boolean(data && !data.items.length)}>
          {data?.items.map((row) => <tr key={row.id} className="align-top hover:bg-white/[0.02]">
            <td className="whitespace-nowrap py-3 pr-3 text-xs text-white/50">{new Date(row.createdAt).toLocaleString('en-IN')}</td>
            <td className="px-3 py-3 font-mono text-xs text-emerald-300">{row.action}</td>
            <td className="px-3 py-3 text-xs">{row.entityType ?? '—'}<p className="font-mono text-[10px] text-white/30">{row.entityId ?? ''}</p></td>
            <td className="px-3 py-3 font-mono text-[10px] text-white/45">{row.tenantId ?? '—'}</td>
            <td className="px-3 py-3 text-xs">{row.actorType ?? 'user'}<p className="font-mono text-[10px] text-white/30">{row.actorId ?? 'system'}</p></td>
            <td className="max-w-[320px] px-3 py-3 text-[10px] text-white/45"><code className="block truncate">{row.meta ? JSON.stringify(row.meta) : '—'}</code></td>
          </tr>)}
        </DarkTable>
        {data && totalPages > 1 ? <div className="mt-4 flex items-center justify-between text-xs text-white/50"><span>Page {data.page} / {totalPages}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={btn}>Previous</button><button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className={btn}>Next</button></div></div> : null}
      </Panel>
    </div>
  );
}
