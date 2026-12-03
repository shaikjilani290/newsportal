'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Panel } from '@/components/superadmin/superadmin-shell';
import { EmptyState, Spinner } from '@/components/admin/ui';

interface AuditRow { id: string; action: string; entityType: string; entityId: string | null; tenantId: string | null; userId: string | null; metadata: Record<string, unknown> | null; ip: string | null; createdAt: string }
interface Payload { items: AuditRow[]; total: number; page: number }

export default function SuperadminAuditPage() {
  const [data, setData] = useState<Payload | null>(null); const [page, setPage] = useState(1); const [action, setAction] = useState(''); const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { const query = new URLSearchParams({ page: String(page) }); if (action.trim()) query.set('action', action.trim()); setData(await api<Payload>('/superadmin/audit?' + query.toString())); }
    catch (e) { setError(e instanceof Error ? e.message : 'ఆడిట్ లాగ్ లోడ్ కాలేదు'); }
  }, [page, action]);
  useEffect(() => { load(); }, [load]);
  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-black md:text-3xl">ఆడిట్ లాగ్</h1><p className="mt-1 text-sm text-white/50">ప్లాట్‌ఫారమ్, టెనెంట్ స్థాయి ముఖ్యమైన చర్యలు. ఇది మార్చలేని రికార్డు.</p></div><input value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} placeholder="చర్య ఫిల్టర్ (ఉదా. platform.)" className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm" /></div>
    {error ? <div className="mb-4 rounded border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div> : null}
    {!data ? <Spinner /> : data.items.length ? <>
      <Panel className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead className="text-[10px] uppercase tracking-wider text-white/40"><tr><th className="pb-2 pr-3">సమయం</th><th className="px-3 py-2">చర్య</th><th className="px-3 py-2">ఆబ్జెక్ట్</th><th className="px-3 py-2">టెనెంట్</th><th className="px-3 py-2">IP</th><th className="px-3 py-2">వివరాలు</th></tr></thead><tbody className="divide-y divide-white/10">{data.items.map((row) => <tr key={row.id}><td className="whitespace-nowrap py-2 pr-3 text-xs text-white/40">{new Date(row.createdAt).toLocaleString('te-IN')}</td><td className="px-3 py-2 font-mono text-xs">{row.action}</td><td className="px-3 py-2 text-xs text-white/60">{row.entityType}</td><td className="px-3 py-2 font-mono text-[11px] text-white/40">{row.tenantId ? row.tenantId.slice(0, 8) : '—'}</td><td className="px-3 py-2 font-mono text-[11px] text-white/40">{row.ip ?? '—'}</td><td className="max-w-[320px] truncate px-3 py-2 text-xs text-white/50" title={row.metadata ? JSON.stringify(row.metadata) : undefined}>{row.metadata ? JSON.stringify(row.metadata) : '—'}</td></tr>)}</tbody></table></Panel>
      <div className="mt-4 flex items-center justify-between text-xs text-white/50"><span>మొత్తం {data.total} · పేజీ {data.page}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border border-white/15 px-3 py-1.5 disabled:opacity-40">వెనుక</button><button disabled={data.items.length < 50} onClick={() => setPage((p) => p + 1)} className="rounded border border-white/15 px-3 py-1.5 disabled:opacity-40">ముందు</button></div></div>
    </> : <EmptyState title="రికార్డులు లేవు" text="ఈ ఫిల్టర్‌కు సరిపోయే ఆడిట్ ఎంట్రీలు లేవు." />}
  </div>;
}
