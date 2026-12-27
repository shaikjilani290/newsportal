'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { DarkTable, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { StatusBadge } from '@/components/admin/ui';

interface JobRow { id: string; tenantId: string | null; queue: string; type: string; status: string; attempts: number; maxAttempts: number; availableAt: string; lastError: string | null; completedAt: string | null; createdAt: string }
const btn = 'rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40';

export default function SuperadminJobsPage() {
  const [items, setItems] = useState<JobRow[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    try { setItems(await api<JobRow[]>('/superadmin/jobs' + (status ? '?status=' + status : ''))); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load jobs'); }
  }, [status]);
  useEffect(() => { load(); const timer = window.setInterval(load, 15000); return () => window.clearInterval(timer); }, [load]);
  async function retry(job: JobRow) {
    setBusy(job.id); setError(''); setNotice('');
    try { await api('/superadmin/jobs/' + job.id + '/retry', { method: 'POST', body: '{}' }); setNotice('Job ' + job.type + ' queued again.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Retry failed'); } finally { setBusy(''); }
  }
  return (
    <div>
      <PageTitle title="Jobs & queue" subtitle="Background work: e-paper processing, push campaigns, webhooks and lifecycle tasks. Refreshes every 15 seconds." />
      <Notice error={error} notice={notice} />
      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2"><select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm"><option value="">All jobs</option><option value="queued">Queued</option><option value="running">Running</option><option value="completed">Completed</option><option value="failed">Failed</option></select><button onClick={load} className={btn}>Refresh</button><span className="text-xs text-white/40">{items.length} jobs</span></div>
        <DarkTable head={['Job', 'Tenant', 'Queue', 'Attempts', 'Available', 'Created', 'Status', 'Actions']} empty={!items.length}>
          {items.map((job) => <tr key={job.id} className="align-top hover:bg-white/[0.02]">
            <td className="py-3 pr-3"><p className="font-mono text-xs font-bold">{job.type}</p><p className="text-[10px] text-white/35">{job.id}</p>{job.lastError ? <p className="mt-1 max-w-[260px] text-[10px] text-red-300">{job.lastError}</p> : null}</td>
            <td className="px-3 py-3 font-mono text-[10px] text-white/50">{job.tenantId ?? '—'}</td>
            <td className="px-3 py-3 text-xs">{job.queue}</td>
            <td className="px-3 py-3 text-xs">{job.attempts} / {job.maxAttempts}</td>
            <td className="px-3 py-3 text-xs text-white/50">{new Date(job.availableAt).toLocaleString('en-IN')}</td>
            <td className="px-3 py-3 text-xs text-white/50">{new Date(job.createdAt).toLocaleString('en-IN')}</td>
            <td className="px-3 py-3"><StatusBadge status={job.status} /></td>
            <td className="px-3 py-3 text-right">{job.status === 'failed' || job.status === 'completed' ? <button disabled={busy === job.id} onClick={() => retry(job)} className={btn + ' text-emerald-300'}>Retry</button> : null}</td>
          </tr>)}
        </DarkTable>
      </Panel>
    </div>
  );
}
