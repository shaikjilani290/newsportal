'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/client-api';
import { Button, Card, EmptyState, ErrorBox, PageHeader, Select, Spinner, StatusBadge } from '@/components/admin/ui';
import { useI18n } from '@/components/admin/i18n-provider';
import { Plus, Search, Trash2 } from 'lucide-react';

interface Row { id: string; titleTe: string; status: string; categoryName: string | null; authorName: string | null; updatedAt: string; views: number; isBreaking: boolean }
interface Payload { items: Row[]; total: number; page: number; totalPages: number }

export default function ArticlesPage() {
  const { t, n, d } = useI18n();
  const [data, setData] = useState<Payload | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await api<Payload>('/admin/articles?page=' + page + '&pageSize=20' + (status ? '&status=' + status : '') + (q ? '&q=' + encodeURIComponent(q) : ''))); }
    catch (e) { setError(e instanceof Error ? e.message : t('common.loadFailed')); }
    finally { setLoading(false); }
  }, [page, status, q, t]);
  useEffect(() => { load(); }, [page, status]);
  async function remove(id: string) {
    if (!window.confirm(t('articles.deleteConfirm'))) return;
    try { await api('/admin/articles/' + id, { method: 'DELETE' }); load(); }
    catch (e) { setError(e instanceof Error ? e.message : t('common.deleteFailed')); }
  }
  return (
    <div>
      <PageHeader title={t('articles.title')} subtitle={data ? t('articles.total', { count: n(data.total) }) : t('articles.subtitle')} actions={<Link href="/admin/articles/new"><Button><Plus size={15} className="mr-1 inline" />{t('articles.new')}</Button></Link>} />
      {error ? <ErrorBox message={error} /> : null}
      <Card className="mb-4 p-3"><form onSubmit={(e) => { e.preventDefault(); setPage(1); load(); }} className="flex flex-wrap gap-2"><div className="flex min-w-52 flex-1 items-center gap-2 rounded border border-line px-3"><Search size={15} className="text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('articles.searchPlaceholder')} className="w-full py-1.5 text-sm outline-none" /></div><Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">{t('articles.allStatuses')}</option><option value="published">{t('status.published')}</option><option value="draft">{t('status.draft')}</option><option value="review">{t('status.review')}</option><option value="scheduled">{t('status.scheduled')}</option><option value="archived">{t('status.archived')}</option></Select><Button variant="secondary" type="submit">{t('common.search')}</Button></form></Card>
      {loading ? <Spinner /> : !data?.items.length ? <EmptyState title={t('articles.emptyTitle')} text={t('articles.emptyText')} action={<Link href="/admin/articles/new"><Button>{t('articles.new')}</Button></Link>} /> : (
        <div className="overflow-hidden rounded-lg border border-line bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-line bg-[#faf7f0] text-[11px] uppercase tracking-wider text-muted"><tr><th className="p-3">{t('articles.col.title')}</th><th className="p-3">{t('articles.col.category')}</th><th className="p-3">{t('articles.col.author')}</th><th className="p-3">{t('articles.col.status')}</th><th className="p-3">{t('articles.col.views')}</th><th className="p-3">{t('articles.col.updated')}</th><th className="p-3" /></tr></thead><tbody className="divide-y divide-line">{data.items.map((a) => <tr key={a.id} className="hover:bg-neutral-50"><td className="max-w-xs p-3"><Link href={'/admin/articles/' + a.id} className="line-clamp-2 font-semibold hover:text-brand">{a.titleTe}</Link>{a.isBreaking ? <span className="ml-1 text-[10px] font-bold text-red-700">{t('articles.breaking')}</span> : null}</td><td className="p-3 text-xs text-muted">{a.categoryName ?? '—'}</td><td className="p-3 text-xs text-muted">{a.authorName ?? '—'}</td><td className="p-3"><StatusBadge status={a.status} /></td><td className="p-3 text-xs">{n(a.views ?? 0)}</td><td className="p-3 text-xs text-muted">{d(a.updatedAt)}</td><td className="p-3"><div className="flex justify-end gap-1"><Link href={'/admin/articles/' + a.id} className="rounded p-1.5 text-muted hover:bg-neutral-100" title={t('common.edit')}>✎</Link><button onClick={() => remove(a.id)} className="rounded p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-700" title={t('common.delete')}><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div></div>
      )}
      {data && data.totalPages > 1 ? <div className="mt-4 flex items-center justify-center gap-2"><Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</Button><span className="text-xs text-muted">{page} / {data.totalPages}</span><Button variant="secondary" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>›</Button></div> : null}
    </div>
  );
}
