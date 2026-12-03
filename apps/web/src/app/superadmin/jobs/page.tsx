'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Panel } from '@/components/superadmin/superadmin-shell';
import { EmptyState, Spinner } from '@/components/admin/ui';
import { RefreshCw, RotateCcw } from 'lucide-react';

interface Job { id: string; type: string; status: string; attempts: number; maxAttempts: number; lastError: string | null; tenantId: string | null; createdAt: string; availableAt: string; completedAt: string | null }

export default function SuperadminJobsPage() {
  const [jobs, setJobs] = useState<Job[] | null>(null); const [status, setStatus] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState('');
  const load = useCallback(async () => { try { setJobs(await api<Job[]>('/superadmin/jobs' + (status ? '?status=' + status : ''))); } catch (e) { setError(e instanceof Error ? e.message : 'జాబ్‌లు లోడ్ కాలేదు'); } }, [status]);
  useEffect(() => { load(); }, [load]);
  async function retry(id: string) { setBusy(id); try { await api('/superadmin/jobs/' + id + '/retry', { method: 'POST', body: '{}' }); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'రీట్రై విఫలమైంది'); } finally { setBusy(''); } }
  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-black md:text-3xl">జాబ్‌లు, క్యూ</h1><p className="mt-1 text-sm text-white/50">బ్యాక్‌గ్రౌండ్ పనుల స్థితి. విఫలమైన జాబ్‌లను మళ్లీ నడపండి.</p></div><div className="flex gap-2"><select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm"><option value="">అన్ని స్థితులు</option><option value="queued">క్యూలో</option><option value="processing">ప్రాసెసింగ్</option><option value="completed">పూర్తయినవి</option><option value="failed">విఫలమైనవి</option></select><button onClick={() => load()} className="rounded border border-white/15 px-3 py-2" title="రిఫ్రెష్"><RefreshCw size={16} /></button></div></div>
    {error ? <div className="mb-4 rounded border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div> : null}
    {!jobs ? <Spinner label="జాబ్‌లు లోడ్ అవుతున్నాయి..." /> : jobs.length ? <Panel className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead className="text-[10px] uppercase tracking-wider text-white/40"><tr><th className="pb-2 pr-3">రకం</th><th className="px-3 py-2">స్థితి</th><th className="px-3 py-2">ప్రయత్నాలు</th><th className="px-3 py-2">సృష్టించినది</th><th className="px-3 py-2">లోపం</th><th className="px-3 py-2 text-right">చర్య</th></tr></thead><tbody className="divide-y divide-white/10">{jobs.map((job) => <tr key={job.id}><td className="py-2 pr-3 font-mono text-xs">{job.type}</td><td className="px-3 py-2"><span className={'rounded px-2 py-0.5 text-[10px] font-bold uppercase ' + (job.status === 'failed' ? 'bg-red-500/15 text-red-300' : job.status === 'completed' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-blue-500/15 text-blue-300')}>{job.status}</span></td><td className="px-3 py-2">{job.attempts} / {job.maxAttempts}</td><td className="px-3 py-2 text-xs text-white/40">{new Date(job.createdAt).toLocaleString('te-IN')}</td><td className="max-w-[280px] truncate px-3 py-2 text-xs text-red-300/80" title={job.lastError ?? undefined}>{job.lastError ?? '—'}</td><td className="px-3 py-2 text-right">{job.status === 'failed' ? <button disabled={busy === job.id} onClick={() => retry(job.id)} className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-xs hover:bg-white/15"><RotateCcw size={12} /> రీట్రై</button> : null}</td></tr>)}</tbody></table></Panel> : <EmptyState title="జాబ్‌లు లేవు" text="ఈ ఫిల్టర్‌కు సరిపోయే ప్రాసెసింగ్ పనులు లేవు." />}
  </div>;
}
