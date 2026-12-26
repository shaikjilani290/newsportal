'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Button, Card, EmptyState, ErrorBox, Input, PageHeader, Select, Spinner } from '@/components/admin/ui';
import { MediaPicker, type MediaItem } from '@/components/admin/media-picker';
import { ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';

interface Ad {
  id: string; name: string; slot: string; type: string; imageKey: string | null; targetUrl: string | null;
  html: string | null; adsenseCode: string | null; isActive: boolean; impressions: number; clicks: number;
  startsAt: string | null; endsAt: string | null;
}
const slots = ['header', 'home-middle', 'article-top', 'article-bottom', 'sidebar', 'epaper', 'footer', 'sticky-mobile'];
const blank = { name: '', slot: 'home-middle', type: 'image', targetUrl: '', html: '', adsenseCode: '', isActive: true, startsAt: '', endsAt: '' };

export default function AdsPage() {
  const [items, setItems] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ ...blank });
  const [image, setImage] = useState<MediaItem | null>(null);
  const [picker, setPicker] = useState(false);

  async function load() {
    setLoading(true);
    try { setItems(await api<Ad[]>('/admin/site/ads')); }
    catch (e) { setError(e instanceof Error ? e.message : 'లోడ్ విఫలమైంది'); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  function open(ad?: Ad) {
    if (ad) {
      setEditing(ad.id);
      setForm({
        name: ad.name, slot: ad.slot, type: ad.type, targetUrl: ad.targetUrl ?? '',
        html: ad.html ?? '', adsenseCode: ad.adsenseCode ?? '', isActive: ad.isActive,
        startsAt: ad.startsAt ? ad.startsAt.slice(0, 16) : '', endsAt: ad.endsAt ? ad.endsAt.slice(0, 16) : '',
      });
      setImage(ad.imageKey ? { id: '', key: ad.imageKey, url: '/api/media/' + ad.imageKey, variants: {}, alt: null, caption: null, width: 0, height: 0, mime: '', size: 0, createdAt: '' } : null);
    } else { setEditing(null); setForm({ ...blank }); setImage(null); }
    setShow(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const body = {
        ...form,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
        html: form.type === 'html' ? form.html : null,
        adsenseCode: form.type === 'adsense' ? form.adsenseCode : null,
        targetUrl: form.targetUrl || null,
        imageKey: image?.key ?? null,
      };
      await api(editing ? '/admin/site/ads/' + editing : '/admin/site/ads', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body) });
      setShow(false);
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'సేవ్ విఫలమైంది'); }
  }

  async function remove(id: string) {
    if (!window.confirm('ప్రకటన తొలగించాలా?')) return;
    try { await api('/admin/site/ads/' + id, { method: 'DELETE' }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'విఫలమైంది'); }
  }

  return (
    <div>
      <PageHeader title="ప్రకటనలు" subtitle="స్లాట్ వారీగా బ్యానర్లు, HTML, AdSense." actions={<Button onClick={() => open()}><Plus size={15} className="mr-1 inline" />కొత్త ప్రకటన</Button>} />
      {error ? <ErrorBox message={error} /> : null}
      {loading ? <Spinner /> : !items.length ? <EmptyState title="ప్రకటనలు లేవు" text="మొదటి బ్యానర్‌ను జోడించండి." /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((ad) => (
            <Card key={ad.id} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold">{ad.name}</h3>
                  <p className="text-[11px] text-muted">{ad.slot} · {ad.type} · {ad.isActive ? 'యాక్టివ్' : 'ఆఫ్'}</p>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => open(ad)} className="rounded p-1.5 text-muted hover:bg-neutral-100"><Pencil size={14} /></button>
                  <button onClick={() => remove(ad.id)} className="rounded p-1.5 text-neutral-400 hover:text-red-700"><Trash2 size={14} /></button>
                </div>
              </div>
              {ad.imageKey ? <img src={'/api/media/' + ad.imageKey} alt="" className="mt-2 h-24 w-full rounded object-cover" /> : null}
              <p className="mt-2 text-xs text-muted">{ad.impressions.toLocaleString('te-IN')} ఇంప్రెషన్లు · {ad.clicks.toLocaleString('te-IN')} క్లిక్కులు</p>
            </Card>
          ))}
        </div>
      )}
      {show ? (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/40 p-4">
          <form onSubmit={save} className="mx-auto my-6 w-full max-w-xl rounded-lg bg-white p-5">
            <h2 className="text-lg font-black">{editing ? 'ప్రకటన సవరించు' : 'కొత్త ప్రకటన'}</h2>
            <div className="mt-4 space-y-3">
              <Input label="పేరు" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <Select label="స్లాట్" value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>{slots.map((s) => <option key={s}>{s}</option>)}</Select>
                <Select label="రకం" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="image">చిత్రం</option><option value="html">HTML</option><option value="adsense">AdSense</option></Select>
              </div>
              {form.type === 'image' ? (
                <div>
                  <button type="button" onClick={() => setPicker(true)} className="flex w-full items-center justify-center gap-2 rounded border-2 border-dashed border-line p-4 text-sm text-muted hover:border-brand">
                    {image ? <img src={image.url} alt="" className="max-h-28 rounded" /> : <><ImagePlus size={18} /> బ్యానర్ చిత్రం ఎంచుకోండి</>}
                  </button>
                  <Input label="లక్ష్య URL" type="url" className="mt-2" value={form.targetUrl} onChange={(e) => setForm({ ...form, targetUrl: e.target.value })} />
                </div>
              ) : null}
              {form.type === 'html' ? <label className="block text-xs font-bold">HTML కోడ్<textarea rows={5} value={form.html} onChange={(e) => setForm({ ...form, html: e.target.value })} className="mt-1 w-full rounded border border-line p-2 font-mono text-xs" /></label> : null}
              {form.type === 'adsense' ? <label className="block text-xs font-bold">AdSense కోడ్<textarea rows={5} value={form.adsenseCode} onChange={(e) => setForm({ ...form, adsenseCode: e.target.value })} className="mt-1 w-full rounded border border-line p-2 font-mono text-xs" /></label> : null}
              <div className="grid grid-cols-2 gap-3">
                <Input type="datetime-local" label="ప్రారంభం" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
                <Input type="datetime-local" label="ముగింపు" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> యాక్టివ్</label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setShow(false)}>రద్దు</Button>
              <Button type="submit">సేవ్</Button>
            </div>
          </form>
        </div>
      ) : null}
      <MediaPicker open={picker} onClose={() => setPicker(false)} onSelect={(media) => setImage(media)} />
    </div>
  );
}
