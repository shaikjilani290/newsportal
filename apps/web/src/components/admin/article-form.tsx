'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { api } from '@/lib/client-api';
import { Button, Card, ErrorBox, Input, PageHeader, Select, Spinner, Textarea } from './ui';
import { MediaPicker, type MediaItem } from './media-picker';
import { Eye, ImagePlus, Save, Send, X } from 'lucide-react';

const RichEditor = dynamic(() => import('./rich-editor'), { ssr: false, loading: () => <div className="skeleton h-72 rounded" /> });
interface Category { id: string; nameTe: string; slug: string }
interface District { id: string; name: string; state: string }
interface Staff { id: string; name: string; role: string }
interface ArticleResponse {
  id: string; titleTe: string; titleEn: string | null; summaryTe: string | null; bodyTe: string; categoryId: string; districtId: string | null;
  imageId: string | null; image: MediaItem | null; imageCaption: string | null; imageCredit: string | null; tags: Array<{ name: string }>;
  status: string; isBreaking: boolean; isPremium: boolean; allowComments: boolean; seoTitle: string | null; seoDescription: string | null;
  publishedAt: string | null; slug: string; authorId: string;
}
const empty = { titleTe: '', titleEn: '', summaryTe: '', bodyTe: '', categoryId: '', districtId: '', imageId: '', authorId: '', imageCaption: '', imageCredit: '', tags: '', status: 'draft', isBreaking: false, isPremium: false, allowComments: true, sendPush: false, seoTitle: '', seoDescription: '', publishedAt: '' };

export function ArticleForm({ id }: { id?: string }) {
  const router = useRouter();
  const [form, setForm] = useState({ ...empty });
  const [categories, setCategories] = useState<Category[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [image, setImage] = useState<MediaItem | null>(null);
  const [picker, setPicker] = useState(false);
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dirty, setDirty] = useState(false);
  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) { setForm((current) => ({ ...current, [key]: value })); setDirty(true); }
  useEffect(() => {
    Promise.allSettled([api<Category[]>('/admin/categories'), api<District[]>('/admin/districts'), api<{ items: Staff[] }>('/admin/users?role=staff')]).then((results) => {
      if (results[0].status === 'fulfilled') setCategories(results[0].value);
      if (results[1].status === 'fulfilled') setDistricts(results[1].value);
      if (results[2].status === 'fulfilled') setStaff(results[2].value.items);
    });
    if (id) api<ArticleResponse>('/admin/articles/' + id).then((article) => {
      setForm({ titleTe: article.titleTe, titleEn: article.titleEn ?? '', summaryTe: article.summaryTe ?? '', bodyTe: article.bodyTe, categoryId: article.categoryId, districtId: article.districtId ?? '', imageId: article.imageId ?? '', authorId: article.authorId ?? '', imageCaption: article.imageCaption ?? '', imageCredit: article.imageCredit ?? '', tags: article.tags.map((t) => t.name).join(', '), status: article.status, isBreaking: article.isBreaking, isPremium: article.isPremium, allowComments: article.allowComments, sendPush: false, seoTitle: article.seoTitle ?? '', seoDescription: article.seoDescription ?? '', publishedAt: article.publishedAt ? new Date(article.publishedAt).toISOString().slice(0, 16) : '' });
      setImage(article.image); setLoading(false); setDirty(false);
    }).catch((e) => { setError(e instanceof Error ? e.message : 'వార్త లోడ్ విఫలమైంది'); setLoading(false); });
  }, [id]);
  useEffect(() => { if (!dirty) return; function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = ''; } window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);
  function payload() {
    return { titleTe: form.titleTe, titleEn: form.titleEn || null, summaryTe: form.summaryTe || null, bodyTe: form.bodyTe, categoryId: form.categoryId, districtId: form.districtId || null, authorId: form.authorId || null, imageId: image?.id ?? null, imageCaption: form.imageCaption || null, imageCredit: form.imageCredit || null, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean), status: form.status, isBreaking: form.isBreaking, isPremium: form.isPremium, allowComments: form.allowComments, sendPush: form.sendPush, seoTitle: form.seoTitle || null, seoDescription: form.seoDescription || null, publishedAt: form.publishedAt ? new Date(form.publishedAt).toISOString() : null };
  }
  async function save(status?: string) {
    setSaving(true); setError(''); setNotice('');
    try {
      const body = JSON.stringify({ ...payload(), ...(status ? { status } : {}) });
      const saved = await api<{ id: string; slug: string }>(id ? '/admin/articles/' + id : '/admin/articles', { method: id ? 'PATCH' : 'POST', body });
      setDirty(false); setNotice(status === 'published' ? 'వార్త ప్రచురించబడింది.' : 'సేవ్ చేయబడింది.');
      if (!id) { router.replace('/admin/articles/' + saved.id); }
      if (status) setForm((current) => ({ ...current, status }));
    } catch (e) { setError(e instanceof Error ? e.message : 'సేవ్ విఫలమైంది'); }
    finally { setSaving(false); }
  }
  if (loading) return <Spinner />;
  return (
    <div>
      <PageHeader title={id ? 'వార్త సవరించండి' : 'కొత్త వార్త'} subtitle="తెలుగులో రాయండి. ఆటో-సేవ్ లేదు; సేవ్ నొక్కండి." actions={<><Button variant="secondary" onClick={() => window.open('/admin/articles/' + (id ?? ''), '_blank')} disabled={!id}><Eye size={15} className="mr-1 inline" />ప్రివ్యూ</Button><Button variant="secondary" onClick={() => save()} disabled={saving}><Save size={15} className="mr-1 inline" />సేవ్</Button>{form.status !== 'published' ? <Button onClick={() => save('published')} disabled={saving}><Send size={15} className="mr-1 inline" />ప్రచురించు</Button> : null}</>} />
      {error ? <ErrorBox message={error} /> : null}{notice ? <div className="mb-4 rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div> : null}
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Card className="space-y-4 p-4">
            <Input label="తెలుగు శీర్షిక *" value={form.titleTe} onChange={(e) => set('titleTe', e.target.value)} placeholder="ముఖ్యమైన వార్త శీర్షిక" maxLength={300} />
            <Input label="English headline" value={form.titleEn} onChange={(e) => set('titleEn', e.target.value)} placeholder="Optional English headline" maxLength={300} />
            <Textarea label="సారాంశం" value={form.summaryTe} onChange={(e) => set('summaryTe', e.target.value)} rows={3} maxLength={2000} placeholder="రెండు-మూడు వాక్యాల సారాంశం" />
            <div><span className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted">వార్త *</span><RichEditor value={form.bodyTe} onChange={(html) => set('bodyTe', html)} /></div>
          </Card>
          {image ? <Card className="p-4"><div className="relative overflow-hidden rounded"><img src={image.variants.w1024 ?? image.url} alt={image.alt ?? ''} className="max-h-72 w-full object-cover" /><button onClick={() => { setImage(null); set('imageId', ''); }} className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white" aria-label="చిత్రం తొలగించు"><X size={16} /></button></div><div className="mt-2 grid gap-2 sm:grid-cols-2"><Input label="క్యాప్షన్" value={form.imageCaption} onChange={(e) => set('imageCaption', e.target.value)} /><Input label="ఫొటో క్రెడిట్" value={form.imageCredit} onChange={(e) => set('imageCredit', e.target.value)} /></div></Card> : <button onClick={() => setPicker(true)} className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line bg-white py-8 text-sm font-semibold text-muted hover:border-brand hover:text-brand"><ImagePlus size={20} /> ప్రధాన చిత్రం ఎంచుకోండి</button>}
          <Card className="space-y-4 p-4"><h2 className="font-black">SEO</h2><Input label="SEO శీర్షిక" value={form.seoTitle} onChange={(e) => set('seoTitle', e.target.value)} maxLength={200} /><Textarea label="SEO వివరణ" value={form.seoDescription} onChange={(e) => set('seoDescription', e.target.value)} rows={3} maxLength={400} /></Card>
        </div>
        <aside className="space-y-4">
          <Card className="space-y-3 p-4"><h2 className="font-black">ప్రచురణ</h2><Select label="స్థితి" value={form.status} onChange={(e) => set('status', e.target.value)}><option value="draft">డ్రాఫ్ట్</option><option value="review">సమీక్షకు పంపు</option><option value="published">ప్రచురించు</option><option value="scheduled">షెడ్యూల్</option><option value="archived">ఆర్కైవ్</option></Select>{form.status === 'scheduled' ? <Input type="datetime-local" label="ప్రచురణ సమయం" value={form.publishedAt} onChange={(e) => set('publishedAt', e.target.value)} /> : null}<div className="space-y-2 border-t border-line pt-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isBreaking} onChange={(e) => set('isBreaking', e.target.checked)} className="accent-red-700" /> బ్రేకింగ్ న్యూస్</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isPremium} onChange={(e) => set('isPremium', e.target.checked)} /> ప్రీమియం (సబ్‌స్క్రైబర్లకు)</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.allowComments} onChange={(e) => set('allowComments', e.target.checked)} /> వ్యాఖ్యలు అనుమతించు</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.sendPush} onChange={(e) => set('sendPush', e.target.checked)} /> పుష్ నోటిఫికేషన్ పంపు</label></div></Card>
          <Card className="space-y-3 p-4"><h2 className="font-black">వర్గీకరణ</h2><Select label="విభాగం *" value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}><option value="">ఎంచుకోండి</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.nameTe}</option>)}</Select><Select label="జిల్లా" value={form.districtId} onChange={(e) => set('districtId', e.target.value)}><option value="">జాతీయం / రాష్ట్రం</option>{districts.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.state})</option>)}</Select><Select label="రచయిత" value={form.authorId} onChange={(e) => set('authorId', e.target.value)}><option value="">నేను</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select><Input label="ట్యాగ్‌లు (కామాతో)" value={form.tags} onChange={(e) => set('tags', e.target.value)} placeholder="హైదరాబాద్, ఎన్నికలు" /></Card>
        </aside>
      </div>
      <MediaPicker open={picker} onClose={() => setPicker(false)} onSelect={(media) => { setImage(media); set('imageId', media.id); }} />
    </div>
  );
}
