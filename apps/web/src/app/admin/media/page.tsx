'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, uploadMedia } from '@/lib/client-api';
import { Button, EmptyState, ErrorBox, PageHeader, Spinner } from '@/components/admin/ui';
import { MediaItem } from '@/components/admin/media-picker';
import { useI18n } from '@/components/admin/i18n-provider';
import { Trash2, Upload, Search } from 'lucide-react';

export default function MediaPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<MediaItem[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [q, setQ] = useState(''); const [uploading, setUploading] = useState(false); const [editing, setEditing] = useState<MediaItem | null>(null); const fileRef = useRef<HTMLInputElement>(null);
  const load = useCallback(async (search = '') => { setLoading(true); try { const data = await api<{ items: MediaItem[] }>('/admin/media?pageSize=60' + (search ? '&q=' + encodeURIComponent(search) : '')); setItems(data.items); } catch (e) { setError(e instanceof Error ? e.message : t('common.loadFailed')); } finally { setLoading(false); } }, [t]);
  useEffect(() => { load(); }, []);
  async function upload(files: FileList) {
    setUploading(true); setError('');
    try { for (const file of Array.from(files)) await uploadMedia(file); await load(q); }
    catch (e) { setError(e instanceof Error ? e.message : t('media.uploadFailed')); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  }
  async function remove(id: string) { if (!window.confirm(t('media.deleteConfirm'))) return; try { await api('/admin/media/' + id, { method: 'DELETE' }); setItems((list) => list.filter((i) => i.id !== id)); } catch (e) { setError(e instanceof Error ? e.message : t('common.deleteFailed')); } }
  async function saveMeta(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return; const fd = new FormData(event.currentTarget);
    try { const updated = await api<MediaItem>('/admin/media/' + editing.id, { method: 'PATCH', body: JSON.stringify({ alt: fd.get('alt'), caption: fd.get('caption'), credit: fd.get('credit') }) }); setItems((list) => list.map((i) => i.id === updated.id ? updated : i)); setEditing(null); }
    catch (e) { setError(e instanceof Error ? e.message : t('common.saveFailed')); }
  }
  return (
    <div>
      <PageHeader title={t('media.title')} subtitle={t('media.subtitle')} actions={<><input ref={fileRef} type="file" multiple accept="image/*" className="hidden" onChange={(e) => e.target.files && upload(e.target.files)} /><Button onClick={() => fileRef.current?.click()} disabled={uploading}><Upload size={15} className="mr-1 inline" />{uploading ? t('media.uploading') : t('media.upload')}</Button></>} />
      {error ? <ErrorBox message={error} /> : null}
      <form onSubmit={(e) => { e.preventDefault(); load(q); }} className="mb-4 flex max-w-md gap-2"><div className="flex flex-1 items-center gap-2 rounded border border-line bg-white px-3"><Search size={15} className="text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('media.searchPlaceholder')} className="w-full py-2 text-sm outline-none" /></div><Button variant="secondary">{t('common.search')}</Button></form>
      {loading ? <Spinner /> : !items.length ? <EmptyState title={t('media.emptyTitle')} text={t('media.emptyText')} /> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{items.map((item) => <div key={item.id} className="group overflow-hidden rounded-lg border border-line bg-white"><img src={item.variants.w320 ?? item.url} alt={item.alt ?? ''} className="aspect-square w-full object-cover" loading="lazy" /><div className="p-2"><p className="truncate text-[11px] font-semibold">{item.alt || t('media.noAlt')}</p><p className="text-[10px] text-muted">{item.width}×{item.height} · {Math.round(item.size / 1024)} KB</p><div className="mt-1 flex justify-between"><button onClick={() => setEditing(item)} className="text-[10px] font-bold text-brand">{t('media.details')}</button><button onClick={() => remove(item.id)} className="text-neutral-400 hover:text-red-700" aria-label={t('common.delete')}><Trash2 size={13} /></button></div></div></div>)}</div>
      )}
      {editing ? <div className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4"><form onSubmit={saveMeta} className="w-full max-w-md rounded-lg bg-white p-5"><h2 className="font-black">{t('media.details')}</h2><img src={editing.url} alt="" className="mt-3 max-h-48 w-full rounded object-contain bg-neutral-100" /><label className="mt-3 block text-xs font-bold">{t('media.alt')}</label><input name="alt" defaultValue={editing.alt ?? ''} className="w-full rounded border border-line px-3 py-2 text-sm" /><label className="mt-2 block text-xs font-bold">{t('media.caption')}</label><input name="caption" defaultValue={editing.caption ?? ''} className="w-full rounded border border-line px-3 py-2 text-sm" /><label className="mt-2 block text-xs font-bold">{t('media.credit')}</label><input name="credit" className="w-full rounded border border-line px-3 py-2 text-sm" /><div className="mt-4 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setEditing(null)}>{t('common.cancel')}</Button><Button type="submit">{t('common.save')}</Button></div></form></div> : null}
    </div>
  );
}
