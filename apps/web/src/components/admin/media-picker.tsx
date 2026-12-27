'use client';
import { useEffect, useState } from 'react';
import { api, uploadMedia } from '@/lib/client-api';
import { Modal, Spinner } from './ui';
import { useI18n } from './i18n-provider';

export interface MediaItem { id: string; key: string; url: string; variants: Record<string, string>; alt: string | null; caption: string | null; width: number; height: number; mime: string; size: number; createdAt: string }

export function MediaPicker({ open, onClose, onSelect, title }: { open: boolean; onClose: () => void; onSelect: (media: MediaItem) => void; title?: string }) {
  const { t } = useI18n();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setLoading(true);
    api<{ items: MediaItem[] }>('/admin/media?pageSize=48').then((r) => setItems(r.items)).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [open]);
  async function upload(file: File) {
    setError(''); setLoading(true);
    try { const result = await uploadMedia(file); setItems((current) => [result as MediaItem, ...current]); onSelect(result as MediaItem); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : t('picker.uploadFailed')); }
    finally { setLoading(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title={title ?? t('picker.title')} wide>
      <div className="mb-3 flex items-center justify-between gap-3"><label className="cursor-pointer rounded border border-line px-3 py-2 text-xs font-bold hover:border-brand">{t('picker.upload')}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} /></label><span className="text-xs text-muted">{t('picker.files', { count: items.length })}</span></div>
      {error ? <p className="mb-3 rounded bg-red-50 p-2 text-xs text-red-700">{error}</p> : null}
      {loading ? <Spinner /> : <div className="grid max-h-[55vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4 md:grid-cols-6">{items.map((item) => <button key={item.id} onClick={() => { onSelect(item); onClose(); }} className="group overflow-hidden rounded border border-line text-left hover:border-brand"><img src={item.variants.w320 ?? item.url} alt={item.alt ?? ''} className="aspect-square w-full object-cover" loading="lazy" /><span className="block truncate p-1.5 text-[10px] text-muted">{item.alt ?? item.width + '×' + item.height}</span></button>)}{!items.length ? <p className="col-span-full py-8 text-center text-sm text-muted">{t('picker.empty')}</p> : null}</div>}
    </Modal>
  );
}
