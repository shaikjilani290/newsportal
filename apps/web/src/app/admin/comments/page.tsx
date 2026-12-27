'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Button, EmptyState, ErrorBox, PageHeader, Spinner, StatusBadge } from '@/components/admin/ui';
import { useI18n } from '@/components/admin/i18n-provider';

interface Comment { id: string; body: string; authorName: string | null; status: string; createdAt: string; articleId: string; ip: string | null }
const tabs: Array<{ value: string; key: 'comments.pending' | 'comments.approved' | 'comments.rejected' | 'comments.all' }> = [
  { value: 'pending', key: 'comments.pending' },
  { value: 'approved', key: 'comments.approved' },
  { value: 'rejected', key: 'comments.rejected' },
  { value: '', key: 'comments.all' },
];
export default function CommentsPage() {
  const { t, dt } = useI18n();
  const [items, setItems] = useState<Comment[]>([]); const [status, setStatus] = useState('pending'); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = useCallback(async () => { setLoading(true); try { setItems(await api<Comment[]>('/admin/comments' + (status ? '?status=' + status : ''))); } catch (e) { setError(e instanceof Error ? e.message : t('common.loadFailed')); } finally { setLoading(false); } }, [status, t]);
  useEffect(() => { load(); }, [status]);
  async function moderate(id: string, value: 'approved' | 'rejected') { try { await api('/admin/comments/' + id, { method: 'PATCH', body: JSON.stringify({ status: value }) }); setItems((list) => list.filter((i) => i.id !== id)); } catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); } }
  async function remove(id: string) { if (!window.confirm(t('comments.deleteConfirm'))) return; try { await api('/admin/comments/' + id, { method: 'DELETE' }); setItems((list) => list.filter((i) => i.id !== id)); } catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); } }
  return (
    <div>
      <PageHeader title={t('comments.title')} subtitle={t('comments.subtitle')} />
      {error ? <ErrorBox message={error} /> : null}
      <div className="mb-4 flex gap-1 rounded-lg border border-line bg-white p-1">{tabs.map((item) => <button key={item.value} onClick={() => setStatus(item.value)} className={'rounded px-3 py-1.5 text-xs font-bold ' + (status === item.value ? 'bg-brand text-white' : 'text-muted hover:bg-neutral-100')}>{t(item.key)}</button>)}</div>
      {loading ? <Spinner /> : !items.length ? <EmptyState title={t('comments.emptyTitle')} text={t('comments.emptyText')} /> : <div className="space-y-3">{items.map((c) => <div key={c.id} className="rounded-lg border border-line bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="text-sm font-bold">{c.authorName || t('comments.anonymous')}</span><StatusBadge status={c.status} /><span className="text-[11px] text-muted">{dt(c.createdAt)}</span>{c.ip ? <span className="text-[10px] text-neutral-400">{c.ip}</span> : null}</div><div className="flex gap-1">{c.status !== 'approved' ? <Button variant="secondary" onClick={() => moderate(c.id, 'approved')}>{t('comments.approve')}</Button> : null}{c.status !== 'rejected' ? <Button variant="danger" onClick={() => moderate(c.id, 'rejected')}>{t('comments.reject')}</Button> : null}<Button variant="ghost" onClick={() => remove(c.id)}>{t('comments.delete')}</Button></div></div><p className="mt-2 text-sm leading-6">{c.body}</p></div>)}</div>}
    </div>
  );
}
