'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from '@/lib/client-api';
import { Button, Card, ErrorBox, PageHeader, Spinner } from '@/components/admin/ui';
import { useI18n } from '@/components/admin/i18n-provider';
import { ArrowLeft, Check, Copy, Crop, Trash2 } from 'lucide-react';

interface PageItem { id: string; pageNumber: number; width: number; height: number; medUrl: string; thumbUrl: string }
interface Clip { id: string; url: string; shareUrl: string; pageId: string; x: number; y: number; width: number; height: number }
interface Detail { edition: { id: string; editionName: string; publishDate: string; status: string }; pages: PageItem[]; clips: Clip[] }
interface Selection { x: number; y: number; width: number; height: number }

export default function ClipEditorPage() {
  const { t, d } = useI18n();
  const params = useParams<{ id: string }>();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [page, setPage] = useState<PageItem | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [dragging, setDragging] = useState<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const imageRef = useRef<HTMLImageElement>(null);

  const load = useCallback(() => {
    api<Detail>('/admin/epaper/' + params.id).then((value) => {
      setDetail(value);
      setPage((current) => current ?? value.pages[0] ?? null);
    }).catch((e) => setError(e instanceof Error ? e.message : t('common.loadFailed')));
  }, [params.id, t]);
  useEffect(() => { load(); }, []);

  function point(event: React.PointerEvent<HTMLDivElement>): { x: number; y: number } {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)), y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)) };
  }
  function down(event: React.PointerEvent<HTMLDivElement>) {
    const start = point(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(start);
    setSelection({ x: start.x, y: start.y, width: 0, height: 0 });
  }
  function move(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    const current = point(event);
    setSelection({ x: Math.min(dragging.x, current.x), y: Math.min(dragging.y, current.y), width: Math.abs(current.x - dragging.x), height: Math.abs(current.y - dragging.y) });
  }
  function up() { setDragging(null); }

  async function saveClip() {
    if (!page || !selection || !imageRef.current) return;
    const rect = imageRef.current.getBoundingClientRect();
    const scaleX = page.width / rect.width;
    const scaleY = page.height / rect.height;
    if (selection.width * scaleX < 40 || selection.height * scaleY < 40) { setError(t('epaper.clipTooSmall')); return; }
    setBusy(true); setError('');
    try {
      await api('/admin/epaper/pages/' + page.id + '/clips', {
        method: 'POST',
        body: JSON.stringify({ x: Math.round(selection.x * scaleX), y: Math.round(selection.y * scaleY), width: Math.round(selection.width * scaleX), height: Math.round(selection.height * scaleY) }),
      });
      setSelection(null);
      load();
    } catch (e) { setError(e instanceof Error ? e.message : t('epaper.clipFailed')); } finally { setBusy(false); }
  }
  async function removeClip(id: string) {
    if (!window.confirm(t('epaper.deleteClipConfirm'))) return;
    await api('/admin/epaper/clips/' + id, { method: 'DELETE' }).catch((e) => setError(e instanceof Error ? e.message : t('common.deleteFailed')));
    load();
  }
  async function copy(url: string) {
    const absolute = window.location.origin + url;
    await navigator.clipboard.writeText(absolute).catch(() => undefined);
    setCopied(url);
    window.setTimeout(() => setCopied(''), 1600);
  }

  if (!detail && !error) return <Spinner label={t('epaper.loadingEdition')} />;
  if (!detail) return <ErrorBox message={error} />;
  return (
    <div>
      <PageHeader title={t('epaper.clipTool')} subtitle={detail.edition.editionName + ' · ' + d(detail.edition.publishDate)} actions={<Link href="/admin/epaper" className="flex items-center gap-1 rounded border border-line bg-white px-3 py-2 text-sm font-semibold"><ArrowLeft size={15} /> {t('common.back')}</Link>} />
      {error ? <ErrorBox message={error} /> : null}
      {!detail.pages.length ? <Card className="p-8 text-center text-sm text-muted">{t('epaper.noPagesReady')}</Card> : (
        <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
          <Card className="p-3">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {detail.pages.map((item) => <button key={item.id} onClick={() => { setPage(item); setSelection(null); }} className={'rounded border px-2.5 py-1 text-xs font-semibold ' + (page?.id === item.id ? 'border-brand bg-brand text-white' : 'border-line bg-white')}>{t('epaper.page', { number: item.pageNumber })}</button>)}
            </div>
            {page ? (
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs text-muted"><Crop size={13} /> {t('epaper.clipHint')}</p>
                <div className="relative inline-block max-h-[75vh] touch-none select-none overflow-hidden" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                  <img ref={imageRef} src={page.medUrl} alt={t('epaper.page', { number: page.pageNumber })} draggable={false} className="max-h-[75vh] w-auto cursor-crosshair" />
                  {selection && selection.width > 0 && selection.height > 0 ? <div className="pointer-events-none absolute border-2 border-brand bg-brand/20" style={{ left: selection.x, top: selection.y, width: selection.width, height: selection.height }} /> : null}
                </div>
                <div className="mt-3"><Button onClick={saveClip} disabled={busy || !selection || selection.width < 8 || selection.height < 8}>{busy ? t('epaper.clippingBusy') : t('epaper.saveClip')}</Button></div>
              </div>
            ) : null}
          </Card>
          <div>
            <Card className="p-4"><h2 className="font-black">{t('epaper.clipsTitle')}</h2><p className="mt-1 text-[11px] text-muted">{t('epaper.clipsHint')}</p></Card>
            <div className="mt-3 space-y-3">
              {detail.clips.map((clip) => <Card key={clip.id} className="p-3"><img src={clip.url} alt={t('epaper.clipAlt')} className="max-h-40 w-full rounded object-contain" /><div className="mt-2 flex items-center gap-1"><button onClick={() => copy(clip.shareUrl)} className="flex flex-1 items-center justify-center gap-1 rounded border border-line py-1.5 text-xs font-semibold">{copied === clip.shareUrl ? <Check size={13} /> : <Copy size={13} />}{copied === clip.shareUrl ? t('epaper.copied') : t('epaper.copyLink')}</button><a href={clip.shareUrl} target="_blank" rel="noreferrer" className="rounded border border-line px-2 py-1.5 text-xs">{t('epaper.open')}</a><button onClick={() => removeClip(clip.id)} aria-label={t('common.delete')} className="rounded p-1.5 text-neutral-400 hover:text-red-700"><Trash2 size={15} /></button></div></Card>)}
              {!detail.clips.length ? <p className="rounded border border-dashed border-line p-5 text-center text-xs text-muted">{t('epaper.noClips')}</p> : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
