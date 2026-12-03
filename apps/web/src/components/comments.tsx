'use client';
import { useState } from 'react';
import { api } from '@/lib/client-api';
import type { CommentView } from '@/lib/types';
import { timeAgo } from '@/lib/format';

export function Comments({ articleId, initial, enabled }: { articleId: string; initial: CommentView[]; enabled: boolean }) {
  const [comments, setComments] = useState(initial);
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  if (!enabled) return null;
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setStatus('');
    try {
      const result = await api<{ message: string; id: string }>('/public/comments', { method: 'POST', body: JSON.stringify({ articleId, body, authorName: name, honeypot: '' }) });
      setStatus(result.message); setBody('');
      if (result.id) setComments((current) => [{ id: result.id, body, authorName: name, createdAt: new Date().toISOString(), parentId: null }, ...current]);
    } catch (error) { setStatus(error instanceof Error ? error.message : 'వ్యాఖ్య పంపలేకపోయాం'); }
    finally { setLoading(false); }
  }
  return (
    <section id="comments" className="mt-10 border-t border-line pt-6">
      <h2 className="text-xl font-black">వ్యాఖ్యలు <span className="text-sm font-normal text-muted">({comments.length})</span></h2>
      <div className="mt-4 space-y-3">
        {comments.map((c) => (
          <div key={c.id} className="rounded-lg border border-line bg-white p-4">
            <div className="flex items-center justify-between"><span className="text-sm font-bold">{c.authorName || 'పాఠకుడు'}</span><span className="text-[11px] text-muted">{timeAgo(c.createdAt)}</span></div>
            <p className="mt-1.5 text-sm leading-6">{c.body}</p>
          </div>
        ))}
        {!comments.length ? <p className="text-sm text-muted">మొదటి వ్యాఖ్య మీరే రాయండి.</p> : null}
      </div>
      <form onSubmit={submit} className="mt-5 rounded-lg border border-line bg-white p-4">
        <h3 className="font-bold">మీ అభిప్రాయం</h3>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="మీ పేరు" className="mt-3 w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
        <textarea required value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={2000} placeholder="మీ వ్యాఖ్య..." className="mt-2 w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
        <div className="mt-2 flex items-center justify-between gap-3"><p className="text-[11px] text-muted">వ్యాఖ్యలు మోడరేషన్ తర్వాత ప్రచురితమవుతాయి.</p><button disabled={loading || !body.trim()} className="rounded bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{loading ? 'పంపుతోంది...' : 'పంపండి'}</button></div>
        {status ? <p className="mt-2 text-xs text-brand">{status}</p> : null}
      </form>
    </section>
  );
}
