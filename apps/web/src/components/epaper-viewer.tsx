'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/client-api';
import { ChevronLeft, ChevronRight, Download, Lock, Maximize, Minus, Plus, X } from 'lucide-react';

interface Page { id: string; pageNumber: number; width: number; height: number; thumbUrl: string; medUrl: string | null; highUrl: string | null; locked: boolean }
interface Payload { edition: { id: string; editionName: string; publishDate: string; isPremium: boolean; pageCount: number }; pages: Page[]; locked: boolean; freePreviewPages: number }

export function EpaperViewer({ id }: { id: string }) {
  const [data, setData] = useState<Payload | null>(null);
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState('');
  const [full, setFull] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const touchStart = useRef<number | null>(null);

  useEffect(() => {
    api<Payload>('/public/epaper/editions/' + id).then((payload) => { setData(payload); setPage(0); }).catch((e) => setError(e instanceof Error ? e.message : 'లోడ్ విఫలమైంది'));
  }, [id]);

  const go = useCallback((next: number) => {
    if (!data) return;
    setPage(Math.max(0, Math.min(data.pages.length - 1, next)));
    setZoom(1);
  }, [data]);

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(page + 1);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(page - 1);
      if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(4, z + 0.25));
      if (e.key === '-') setZoom((z) => Math.max(0.5, z - 0.25));
      if (e.key === 'Escape') setFull(false);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [go, page]);

  async function downloadPdf() {
    setPdfLoading(true);
    try { const result = await api<{ url: string }>('/public/epaper/editions/' + id + '/pdf'); window.location.href = result.url; }
    catch (e) { setError(e instanceof Error ? e.message : 'PDF అందుబాటులో లేదు'); }
    finally { setPdfLoading(false); }
  }

  if (error) return <div className="container-shell py-20 text-center"><h1 className="text-2xl font-black">ఈ-పేపర్ తెరవలేకపోయాం</h1><p className="mt-2 text-sm text-red-700">{error}</p><Link href="/epaper" className="mt-4 inline-block text-sm font-bold text-brand">← ఈ-పేపర్ హోమ్</Link></div>;
  if (!data) return <div className="container-shell py-10"><div className="skeleton h-[70vh] rounded-lg" /></div>;
  const current = data.pages[page];
  if (!current) return <div className="container-shell py-20 text-center text-muted">ఈ ఎడిషన్‌లో పేజీలు లేవు.</div>;
  return (
    <div className={'bg-[#25211b] text-white ' + (full ? 'fixed inset-0 z-[100] overflow-auto' : 'min-h-[80vh]')}>
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#1b1712] px-3 py-2">
        <div className="flex items-center gap-3"><Link href="/epaper" className="text-xs text-white/60 hover:text-white">← ఎడిషన్లు</Link><div><p className="text-sm font-bold">{data.edition.editionName}</p><p className="text-[10px] text-white/50">{data.edition.publishDate} · {data.edition.pageCount} పేజీలు</p></div></div>
        <div className="flex items-center gap-1">
          <button onClick={() => go(page - 1)} disabled={page === 0} className="rounded p-2 hover:bg-white/10 disabled:opacity-30" aria-label="మునుపటి పేజీ"><ChevronLeft size={18} /></button>
          <span className="min-w-20 text-center text-xs">{page + 1} / {data.pages.length}</span>
          <button onClick={() => go(page + 1)} disabled={page === data.pages.length - 1} className="rounded p-2 hover:bg-white/10 disabled:opacity-30" aria-label="తరువాత పేజీ"><ChevronRight size={18} /></button>
          <span className="mx-1 h-5 w-px bg-white/20" />
          <button onClick={() => setZoom((z) => Math.max(.5, z - .25))} className="rounded p-2 hover:bg-white/10" aria-label="జూమ్ తగ్గించు"><Minus size={16} /></button>
          <span className="w-10 text-center text-[11px]">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => Math.min(4, z + .25))} className="rounded p-2 hover:bg-white/10" aria-label="జూమ్ పెంచు"><Plus size={16} /></button>
          <button onClick={() => setFull(!full)} className="rounded p-2 hover:bg-white/10" aria-label="పూర్తి స్క్రీన్">{full ? <X size={17} /> : <Maximize size={17} />}</button>
          <button onClick={downloadPdf} disabled={pdfLoading || data.locked} title={data.locked ? 'సబ్‌స్క్రిప్షన్ అవసరం' : 'PDF డౌన్‌లోడ్'} className="rounded p-2 hover:bg-white/10 disabled:opacity-30" aria-label="PDF డౌన్‌లోడ్"><Download size={17} /></button>
        </div>
      </div>
      <div className="flex">
        <div className="hidden w-24 shrink-0 space-y-2 overflow-y-auto border-r border-white/10 p-2 lg:block" style={{ maxHeight: full ? 'calc(100vh - 56px)' : '78vh' }}>
          {data.pages.map((p, index) => <button key={p.id} onClick={() => go(index)} className={'block w-full overflow-hidden rounded border-2 ' + (index === page ? 'border-amber-400' : 'border-transparent opacity-60 hover:opacity-100')}><img src={p.thumbUrl} alt={'పేజీ ' + p.pageNumber} className="w-full" loading="lazy" /><span className="block bg-black/60 py-0.5 text-center text-[10px]">{p.pageNumber}</span></button>)}
        </div>
        <div ref={stage} className="relative flex flex-1 items-start justify-center overflow-auto p-3" style={{ maxHeight: full ? 'calc(100vh - 56px)' : '78vh' }} onTouchStart={(e) => { touchStart.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (touchStart.current === null) return; const delta = e.changedTouches[0].clientX - touchStart.current; if (Math.abs(delta) > 60) go(page + (delta < 0 ? 1 : -1)); touchStart.current = null; }}>
          {current.locked || !current.medUrl ? (
            <div className="relative"><img src={current.thumbUrl} alt={'పేజీ ' + current.pageNumber} className="max-h-[70vh] opacity-40 blur-[2px]" /><div className="absolute inset-0 grid place-items-center bg-black/40 p-4 text-center"><div className="max-w-xs rounded-lg bg-white p-6 text-ink"><Lock className="mx-auto text-brand" /><h2 className="mt-2 text-lg font-black">ప్రీమియం ఈ-పేపర్</h2><p className="mt-1 text-xs leading-5 text-muted">ఈ ఎడిషన్ చదవడానికి రీడర్ సబ్‌స్క్రిప్షన్ అవసరం. మొదటి పేజీ మాత్రమే ఉచితం.</p><Link href="/account" className="mt-4 block rounded bg-brand py-2 text-sm font-bold text-white">సబ్‌స్క్రిప్షన్ తెలుసుకోండి</Link></div></div></div>
          ) : (
            <img src={page === 0 || zoom > 1 ? (current.highUrl ?? current.medUrl) : current.medUrl} alt={'పేజీ ' + current.pageNumber} className="epaper-stage max-w-none rounded shadow-2xl transition-transform" style={{ width: (current.width || 1200) * zoom + 'px', maxWidth: zoom === 1 ? '100%' : 'none' }} draggable={false} />
          )}
        </div>
      </div>
      <div className="flex items-center justify-center gap-3 border-t border-white/10 py-2"><button onClick={() => go(page - 1)} disabled={page === 0} className="rounded border border-white/20 px-3 py-1.5 text-xs disabled:opacity-30">‹ మునుపటి</button><span className="text-xs text-white/50">పేజీ {page + 1}</span><button onClick={() => go(page + 1)} disabled={page === data.pages.length - 1} className="rounded border border-white/20 px-3 py-1.5 text-xs disabled:opacity-30">తరువాత ›</button></div>
    </div>
  );
}
