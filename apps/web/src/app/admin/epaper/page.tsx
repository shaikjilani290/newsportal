'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client-api';
import { Button, Card, EmptyState, ErrorBox, Input, PageHeader, Spinner, StatusBadge } from '@/components/admin/ui';
import { BookOpen, RefreshCw, Trash2, Upload } from 'lucide-react';

interface Edition { id: string; editionName: string; editionSlug: string; publishDate: string; isPremium: boolean; status: string; pageCount: number; error: string | null; createdAt: string }
export default function EpaperAdminPage() {
  const [items, setItems] = useState<Edition[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [uploading, setUploading] = useState(false);
  const [name, setName] = useState('Main Edition'); const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); const [premium, setPremium] = useState(false); const fileRef = useRef<HTMLInputElement>(null);
  async function load() { setLoading(true); try { setItems(await api<Edition[]>('/admin/epaper')); } catch (e) { setError(e instanceof Error ? e.message : 'లోడ్ విఫలమైంది'); } finally { setLoading(false); } }
  useEffect(() => { load(); const timer = window.setInterval(() => { if (items.some((i) => i.status === 'processing')) load(); }, 8000); return () => window.clearInterval(timer); }, [items.some((i) => i.status === 'processing')]);
  async function upload() {
    const file = fileRef.current?.files?.[0]; if (!file) { setError('PDF ఎంచుకోండి'); return; }
    setUploading(true); setError('');
    const fd = new FormData(); fd.append('file', file); fd.append('editionName', name); fd.append('publishDate', date); fd.append('isPremium', String(premium));
    try { await api('/admin/epaper', { method: 'POST', body: fd }); if (fileRef.current) fileRef.current.value = ''; await load(); } catch (e) { setError(e instanceof Error ? e.message : 'అప్‌లోడ్ విఫలమైంది'); } finally { setUploading(false); }
  }
  async function setStatus(id: string, status: string) { try { await api('/admin/epaper/' + id + '/status', { method: 'PATCH', body: JSON.stringify({ status }) }); load(); } catch (e) { setError(e instanceof Error ? e.message : 'విఫలమైంది'); } }
  async function retry(id: string) { try { await api('/admin/epaper/' + id + '/retry', { method: 'POST' }); load(); } catch (e) { setError(e instanceof Error ? e.message : 'విఫలమైంది'); } }
  async function remove(id: string) { if (!window.confirm('ఈ ఎడిషన్, పేజీలు తొలగించాలా?')) return; try { await api('/admin/epaper/' + id, { method: 'DELETE' }); load(); } catch (e) { setError(e instanceof Error ? e.message : 'తొలగించలేకపోయాం'); } }
  return (
    <div>
      <PageHeader title="ఈ-పేపర్" subtitle="PDF అప్‌లోడ్ చేయండి. వెనుకగా పేజీలు WebPగా మారతాయి." />
      {error ? <ErrorBox message={error} /> : null}
      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        <Card className="h-fit p-4"><h2 className="flex items-center gap-2 font-black"><BookOpen size={18} /> కొత్త ఎడిషన్</h2><div className="mt-3 space-y-3"><Input label="ఎడిషన్ పేరు" value={name} onChange={(e) => setName(e.target.value)} /><Input type="date" label="ప్రచురణ తేదీ" value={date} onChange={(e) => setDate(e.target.value)} /><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={premium} onChange={(e) => setPremium(e.target.checked)} /> ప్రీమియం (సబ్‌స్క్రైబర్లకు మాత్రమే)</label><label className="block cursor-pointer rounded border-2 border-dashed border-line p-5 text-center text-sm text-muted hover:border-brand"><Upload className="mx-auto mb-1" size={22} /><span>PDF ఎంచుకోండి (గరిష్ఠం 150MB)</span><input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={() => { const f = fileRef.current?.files?.[0]; if (f) setError(''); }} /></label><Button onClick={upload} disabled={uploading} className="w-full">{uploading ? 'అప్‌లోడ్ అవుతోంది...' : 'అప్‌లోడ్ చేసి ప్రాసెస్ చేయండి'}</Button><p className="text-[11px] leading-5 text-muted">పేజీలు థంబ్‌నెయిల్, మీడియం, హై రిజల్యూషన్ రూపాల్లో తయారవుతాయి. ప్రాసెసింగ్ కొన్ని నిమిషాలు పట్టవచ్చు.</p></div></Card>
        <div>{loading ? <Spinner /> : !items.length ? <EmptyState title="ఎడిషన్లు లేవు" text="మొదటి PDFను అప్‌లోడ్ చేయండి." /> : <div className="space-y-3">{items.map((edition) => <Card key={edition.id} className="p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><div className="flex items-center gap-2"><h3 className="font-black">{edition.editionName}</h3><StatusBadge status={edition.status} />{edition.isPremium ? <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">ప్రీమియం</span> : null}</div><p className="mt-1 text-xs text-muted">{new Date(edition.publishDate).toLocaleDateString('te-IN')} · {edition.pageCount} పేజీలు</p>{edition.error ? <p className="mt-1 max-w-lg text-xs text-red-700">{edition.error}</p> : null}</div><div className="flex flex-wrap gap-1">{edition.status === 'ready' ? <Button onClick={() => setStatus(edition.id, 'published')}>ప్రచురించు</Button> : null}{edition.status === 'published' ? <Button variant="secondary" onClick={() => setStatus(edition.id, 'archived')}>ఆర్కైవ్</Button> : null}{edition.status === 'failed' ? <Button variant="secondary" onClick={() => retry(edition.id)}><RefreshCw size={13} className="mr-1 inline" />మళ్లీ ప్రయత్నించు</Button> : null}{edition.status === 'archived' ? <Button variant="secondary" onClick={() => setStatus(edition.id, 'published')}>తిరిగి ప్రచురించు</Button> : null}<a href={'/admin/epaper/' + edition.id} className="rounded border border-line px-3 py-2 text-sm font-semibold">క్లిప్పింగ్</a><a href={'/epaper/' + edition.id} target="_blank" rel="noreferrer" className="rounded border border-line px-3 py-2 text-sm font-semibold">చూడండి</a><button onClick={() => remove(edition.id)} className="rounded p-2 text-neutral-400 hover:text-red-700"><Trash2 size={16} /></button></div></div></Card>)}</div>}</div>
      </div>
    </div>
  );
}