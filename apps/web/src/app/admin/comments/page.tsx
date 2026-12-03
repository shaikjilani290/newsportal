'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Button, EmptyState, ErrorBox, PageHeader, Spinner, StatusBadge } from '@/components/admin/ui';

interface Comment { id: string; body: string; authorName: string | null; status: string; createdAt: string; articleId: string; ip: string | null }
export default function CommentsPage() {
  const [items, setItems] = useState<Comment[]>([]); const [status, setStatus] = useState('pending'); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  async function load() { setLoading(true); try { setItems(await api<Comment[]>('/admin/comments' + (status ? '?status=' + status : ''))); } catch (e) { setError(e instanceof Error ? e.message : 'లోడ్ విఫలమైంది'); } finally { setLoading(false); } }
  useEffect(() => { load(); }, [status]);
  async function moderate(id: string, value: 'approved' | 'rejected') { try { await api('/admin/comments/' + id, { method: 'PATCH', body: JSON.stringify({ status: value }) }); setItems((list) => list.filter((i) => i.id !== id)); } catch (e) { setError(e instanceof Error ? e.message : 'విఫలమైంది'); } }
  async function remove(id: string) { if (!window.confirm('తొలగించాలా?')) return; try { await api('/admin/comments/' + id, { method: 'DELETE' }); setItems((list) => list.filter((i) => i.id !== id)); } catch (e) { setError(e instanceof Error ? e.message : 'విఫలమైంది'); } }
  return (
    <div>
      <PageHeader title="వ్యాఖ్యలు" subtitle="పాఠకుల వ్యాఖ్యలను సమీక్షించి ప్రచురించండి." />
      {error ? <ErrorBox message={error} /> : null}
      <div className="mb-4 flex gap-1 rounded-lg border border-line bg-white p-1">{['pending', 'approved', 'rejected', ''].map((s) => <button key={s} onClick={() => setStatus(s)} className={'rounded px-3 py-1.5 text-xs font-bold ' + (status === s ? 'bg-brand text-white' : 'text-muted hover:bg-neutral-100')}>{s === 'pending' ? 'పెండింగ్' : s === 'approved' ? 'ఆమోదించినవి' : s === 'rejected' ? 'తిరస్కరించినవి' : 'అన్నీ'}</button>)}</div>
      {loading ? <Spinner /> : !items.length ? <EmptyState title="వ్యాఖ్యలు లేవు" text="ఈ స్థితిలో వ్యాఖ్యలు లేవు." /> : <div className="space-y-3">{items.map((c) => <div key={c.id} className="rounded-lg border border-line bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="text-sm font-bold">{c.authorName || 'అనామక పాఠకుడు'}</span><StatusBadge status={c.status} /><span className="text-[11px] text-muted">{new Date(c.createdAt).toLocaleString('te-IN')}</span>{c.ip ? <span className="text-[10px] text-neutral-400">{c.ip}</span> : null}</div><div className="flex gap-1">{c.status !== 'approved' ? <Button variant="secondary" onClick={() => moderate(c.id, 'approved')}>ఆమోదించు</Button> : null}{c.status !== 'rejected' ? <Button variant="danger" onClick={() => moderate(c.id, 'rejected')}>తిరస్కరించు</Button> : null}<Button variant="ghost" onClick={() => remove(c.id)}>తొలగించు</Button></div></div><p className="mt-2 text-sm leading-6">{c.body}</p></div>)}</div>}
    </div>
  );
}
