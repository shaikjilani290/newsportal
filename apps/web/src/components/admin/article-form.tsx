'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { api } from '@/lib/client-api';
import { Button, Card, ErrorBox, Input, PageHeader, Select, Spinner, Textarea } from './ui';
import { MediaPicker, type MediaItem } from './media-picker';
import { useI18n } from './i18n-provider';
import { BellRing, Eye, ImagePlus, Monitor, Save, Send, Smartphone, X } from 'lucide-react';

const RichEditor = dynamic(() => import('./rich-editor'), { ssr: false, loading: () => <div className="skeleton h-72 rounded" /> });
interface Category { id: string; nameTe: string; slug: string }
interface District { id: string; name: string; state: string }
interface Staff { id: string; name: string; role: string }
interface ArticleResponse {
  id: string; titleTe: string; titleEn: string | null; summaryTe: string | null; shortSummaryTe: string | null; bodyTe: string; categoryId: string; districtId: string | null;
  imageId: string | null; image: MediaItem | null; mobileImageId: string | null; mobileImage: MediaItem | null; imageCaption: string | null; imageCredit: string | null;
  tags: Array<{ name: string }>; status: string; isBreaking: boolean; isPremium: boolean; allowComments: boolean; seoTitle: string | null; seoDescription: string | null;
  publishedAt: string | null; slug: string; authorId: string; contentLanguage?: string | null;
}
const empty = { titleTe: '', titleEn: '', summaryTe: '', shortSummaryTe: '', bodyTe: '', categoryId: '', districtId: '', imageId: '', authorId: '', imageCaption: '', imageCredit: '', tags: '', status: 'draft', isBreaking: false, isPremium: false, allowComments: true, sendPush: false, seoTitle: '', seoDescription: '', publishedAt: '', contentLanguage: 'te' };

export function ArticleForm({ id }: { id?: string }) {
  const router = useRouter();
  const { t, dt } = useI18n();
  const [form, setForm] = useState({ ...empty });
  const [categories, setCategories] = useState<Category[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [image, setImage] = useState<MediaItem | null>(null);
  const [mobileImage, setMobileImage] = useState<MediaItem | null>(null);
  const [picker, setPicker] = useState<'image' | 'mobile' | null>(null);
  const [previewMode, setPreviewMode] = useState<'mobile' | 'desktop'>('mobile');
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
      setForm({ titleTe: article.titleTe, titleEn: article.titleEn ?? '', summaryTe: article.summaryTe ?? '', shortSummaryTe: article.shortSummaryTe ?? '', bodyTe: article.bodyTe, categoryId: article.categoryId, districtId: article.districtId ?? '', imageId: article.imageId ?? '', authorId: article.authorId ?? '', imageCaption: article.imageCaption ?? '', imageCredit: article.imageCredit ?? '', tags: article.tags.map((tag) => tag.name).join(', '), status: article.status, isBreaking: article.isBreaking, isPremium: article.isPremium, allowComments: article.allowComments, sendPush: false, seoTitle: article.seoTitle ?? '', seoDescription: article.seoDescription ?? '', publishedAt: article.publishedAt ? new Date(article.publishedAt).toISOString().slice(0, 16) : '', contentLanguage: article.contentLanguage === 'en' ? 'en' : 'te' });
      setImage(article.image); setMobileImage(article.mobileImage ?? null); setLoading(false); setDirty(false);
    }).catch((e) => { setError(e instanceof Error ? e.message : t('articles.loadFailed')); setLoading(false); });
  }, [id]);
  useEffect(() => { if (!dirty) return; function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = ''; } window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);

  function payload() {
    return { titleTe: form.titleTe, titleEn: form.titleEn || null, summaryTe: form.summaryTe || null, shortSummaryTe: form.shortSummaryTe.trim() || null, bodyTe: form.bodyTe, categoryId: form.categoryId, districtId: form.districtId || null, authorId: form.authorId || null, imageId: image?.id ?? null, mobileImageId: mobileImage?.id ?? null, imageCaption: form.imageCaption || null, imageCredit: form.imageCredit || null, tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean), status: form.status, isBreaking: form.isBreaking, isPremium: form.isPremium, allowComments: form.allowComments, sendPush: form.sendPush, seoTitle: form.seoTitle || null, seoDescription: form.seoDescription || null, publishedAt: form.publishedAt ? new Date(form.publishedAt).toISOString() : null, contentLanguage: form.contentLanguage };
  }

  async function save(status?: string) {
    setSaving(true); setError(''); setNotice('');
    try {
      const body = JSON.stringify({ ...payload(), ...(status ? { status } : {}) });
      const saved = await api<{ id: string; slug: string }>(id ? '/admin/articles/' + id : '/admin/articles', { method: id ? 'PATCH' : 'POST', body });
      setDirty(false);
      setNotice(status === 'published' && form.sendPush ? t('articles.savedPublishedPush') : status === 'published' ? t('articles.savedPublished') : t('articles.savedDraft'));
      if (status === 'published' && form.sendPush) setForm((current) => ({ ...current, sendPush: false }));
      if (!id) router.replace('/admin/articles/' + saved.id);
      if (status) setForm((current) => ({ ...current, status }));
    } catch (e) { setError(e instanceof Error ? e.message : t('articles.saveFailed')); }
    finally { setSaving(false); }
  }

  if (loading) return <Spinner />;
  const mobileCover = mobileImage ?? image;
  const mobileCoverUrl = mobileCover ? (mobileCover.variants.w720 ?? mobileCover.variants.w480 ?? mobileCover.url) : null;
  const shortSummary = form.shortSummaryTe.trim() || form.summaryTe.trim();
  const cropWarning = image && mobileCover === image;
  const categoryName = categories.find((c) => c.id === form.categoryId)?.nameTe ?? t('articles.preview.category');

  return (
    <div>
      <PageHeader title={id ? t('articles.editTitle') : t('articles.newTitle')} subtitle={t('articles.formSubtitle')} actions={<><Button variant="secondary" onClick={() => window.open('/admin/articles/' + (id ?? ''), '_blank')} disabled={!id}><Eye size={15} className="mr-1 inline" />{t('articles.preview')}</Button><Button variant="secondary" onClick={() => save()} disabled={saving}><Save size={15} className="mr-1 inline" />{t('articles.save')}</Button>{form.status !== 'published' ? <Button onClick={() => save('published')} disabled={saving}><Send size={15} className="mr-1 inline" />{t('articles.publish')}</Button> : null}</>} />
      {error ? <ErrorBox message={error} /> : null}{notice ? <div className="mb-4 rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div> : null}
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card className="space-y-4 p-4">
            <Input label={t('articles.titleTe')} value={form.titleTe} onChange={(e) => set('titleTe', e.target.value)} placeholder={t('articles.titleTePlaceholder')} maxLength={300} />
            <Input label={t('articles.titleEn')} value={form.titleEn} onChange={(e) => set('titleEn', e.target.value)} placeholder={t('articles.titleEnPlaceholder')} maxLength={300} />
            <Textarea label={t('articles.summary')} value={form.summaryTe} onChange={(e) => set('summaryTe', e.target.value)} rows={3} maxLength={2000} placeholder={t('articles.summaryPlaceholder')} />
            <div>
              <Textarea label={t('articles.shortSummary')} value={form.shortSummaryTe} onChange={(e) => set('shortSummaryTe', e.target.value)} rows={2} maxLength={280} placeholder={t('articles.shortSummaryPlaceholder')} />
              <p className="mt-1 text-[11px] text-muted">{t('articles.shortSummaryHint', { count: form.shortSummaryTe.trim().length })}</p>
            </div>
            <div><span className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted">{t('articles.body')}</span><RichEditor value={form.bodyTe} onChange={(html) => set('bodyTe', html)} /></div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2"><h2 className="font-black">{t('articles.media')}</h2><span className="text-[11px] text-muted">{t('articles.mediaHint')}</span></div>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-bold text-muted">{t('articles.mainImage')}</p>
                {image ? (
                  <div className="relative overflow-hidden rounded">
                    <img src={image.variants.w1024 ?? image.url} alt={image.alt ?? ''} className="aspect-[16/9] w-full object-cover" />
                    <button onClick={() => { setImage(null); set('imageId', ''); }} className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white" aria-label={t('articles.removeMainImage')}><X size={16} /></button>
                  </div>
                ) : <button onClick={() => setPicker('image')} className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line text-xs font-semibold text-muted hover:border-brand hover:text-brand"><ImagePlus size={20} /> {t('articles.mainImagePlaceholder')}</button>}
              </div>
              <div>
                <p className="mb-1.5 text-xs font-bold text-muted">{t('articles.mobileCover')}</p>
                {mobileImage ? (
                  <div className="relative overflow-hidden rounded">
                    <img src={mobileImage.variants.w720 ?? mobileImage.variants.w480 ?? mobileImage.url} alt={mobileImage.alt ?? ''} className="aspect-[4/5] w-full object-cover" />
                    <button onClick={() => { setMobileImage(null); }} className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white" aria-label={t('articles.removeMobileCover')}><X size={16} /></button>
                  </div>
                ) : <button onClick={() => setPicker('mobile')} className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line text-xs font-semibold text-muted hover:border-brand hover:text-brand"><Smartphone size={20} /> {t('articles.mobileCoverPlaceholder')}</button>}
                {cropWarning ? <p className="mt-1 text-[11px] text-amber-700">{t('articles.mobileCoverCrop')}</p> : null}
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2"><Input label={t('articles.caption')} value={form.imageCaption} onChange={(e) => set('imageCaption', e.target.value)} /><Input label={t('articles.credit')} value={form.imageCredit} onChange={(e) => set('imageCredit', e.target.value)} /></div>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-black">SEO</h2>
            <Input label={t('articles.seoTitle')} value={form.seoTitle} onChange={(e) => set('seoTitle', e.target.value)} maxLength={200} />
            <Textarea label={t('articles.seoDescription')} value={form.seoDescription} onChange={(e) => set('seoDescription', e.target.value)} rows={3} maxLength={400} />
          </Card>
        </div>

        <aside className="space-y-4">
          <Card className="space-y-3 p-4">
            <h2 className="font-black">{t('articles.publishing')}</h2>
            <Select label={t('articles.statusField')} value={form.status} onChange={(e) => set('status', e.target.value)}><option value="draft">{t('articles.status.draft')}</option><option value="review">{t('articles.status.review')}</option><option value="published">{t('articles.status.published')}</option><option value="scheduled">{t('articles.status.scheduled')}</option><option value="archived">{t('articles.status.archived')}</option></Select>
            {form.status === 'scheduled' ? <Input type="datetime-local" label={t('articles.publishAt')} value={form.publishedAt} onChange={(e) => set('publishedAt', e.target.value)} /> : null}
            <div className="space-y-2 border-t border-line pt-3">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isBreaking} onChange={(e) => set('isBreaking', e.target.checked)} className="accent-red-700" /> {t('articles.breakingNews')}</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isPremium} onChange={(e) => set('isPremium', e.target.checked)} /> {t('articles.premium')}</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.allowComments} onChange={(e) => set('allowComments', e.target.checked)} /> {t('articles.allowComments')}</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.sendPush} onChange={(e) => set('sendPush', e.target.checked)} /> {t('articles.sendPush')}</label>
              <p className="text-[11px] leading-5 text-muted">{t('articles.pushHint')}</p>
            </div>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-black">{t('articles.classification')}</h2>
            <Select label={t('articles.categoryField')} value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}><option value="">{t('articles.choose')}</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.nameTe}</option>)}</Select>
            <Select label={t('articles.districtField')} value={form.districtId} onChange={(e) => set('districtId', e.target.value)}><option value="">{t('articles.national')}</option>{districts.map((dd) => <option key={dd.id} value={dd.id}>{dd.name} ({dd.state})</option>)}</Select>
            <Select label={t('articles.authorField')} value={form.authorId} onChange={(e) => set('authorId', e.target.value)}><option value="">{t('articles.me')}</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
            <Select label={t('articles.contentLanguage')} value={form.contentLanguage} onChange={(e) => set('contentLanguage', e.target.value)}><option value="te">{t('articles.contentLanguage.te')}</option><option value="en">{t('articles.contentLanguage.en')}</option></Select>
            <Input label={t('articles.tags')} value={form.tags} onChange={(e) => set('tags', e.target.value)} placeholder={t('articles.tagsPlaceholder')} />
          </Card>

          <Card className="p-4" data-mobile-preview>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-black">{t('articles.livePreview')}</h2>
              <div className="flex gap-1 text-[11px] font-bold">
                <button type="button" onClick={() => setPreviewMode('mobile')} className={'rounded px-2 py-1 ' + (previewMode === 'mobile' ? 'bg-brand text-white' : 'border border-line text-muted')}><Smartphone size={12} className="mr-0.5 inline" /> {t('articles.mobile')}</button>
                <button type="button" onClick={() => setPreviewMode('desktop')} className={'rounded px-2 py-1 ' + (previewMode === 'desktop' ? 'bg-brand text-white' : 'border border-line text-muted')}><Monitor size={12} className="mr-0.5 inline" /> {t('articles.desktop')}</button>
              </div>
            </div>
            {previewMode === 'mobile' ? (
              <div className="mt-3 overflow-hidden rounded-[26px] border-[6px] border-neutral-900 bg-white shadow-xl">
                <div className="flex items-center justify-between bg-neutral-900 px-3 pb-1.5 pt-1 text-[9px] font-bold text-white"><span>9:41</span><span>5G ▮▮▮</span></div>
                <div className="flex items-center justify-between border-b border-neutral-200 px-3 py-2"><span className="text-sm font-black text-brand">{t('articles.preview.siteName')}</span><span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[9px] font-bold">{t('articles.preview.langBadge')}</span></div>
                <div className="p-2">
                  <div className="relative overflow-hidden rounded-2xl border border-neutral-200">
                    <div className="relative aspect-[4/3] bg-neutral-100">
                      {mobileCoverUrl ? <img src={mobileCoverUrl} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full w-full place-items-center bg-gradient-to-br from-brand to-amber-500 text-xs font-bold text-white">{t('articles.preview.image')}</div>}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent" />
                      <div className="absolute left-2 top-2 flex gap-1">
                        {form.isBreaking ? <span className="flex items-center gap-0.5 rounded-lg bg-red-600 px-1.5 py-0.5 text-[9px] font-black text-white"><BellRing size={9} /> {t('articles.preview.breaking')}</span> : null}
                        {form.isPremium ? <span className="rounded-lg bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-black">{t('articles.preview.premium')}</span> : null}
                      </div>
                      <span className="absolute right-2 top-2 rounded-lg bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-white">1/6</span>
                    </div>
                    <div className="space-y-1.5 p-3">
                      <p className="text-[9px] font-black uppercase tracking-wider text-brand">{categoryName} · {t('articles.preview.now')}</p>
                      <p className="line-clamp-3 text-[15px] font-black leading-snug">{form.titleTe || t('articles.preview.title')}</p>
                      <p className="line-clamp-3 text-[11px] leading-relaxed text-neutral-500">{shortSummary || t('articles.preview.summary')}</p>
                      <div className="flex items-center justify-between pt-1 text-[9px] font-semibold text-neutral-500"><span>{t('dashboard.readingTime')}</span><span className="font-black text-brand">{t('dashboard.readMore')}</span></div>
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-1 rounded-xl border border-neutral-200 bg-white py-1.5 text-center text-[8px] font-bold text-neutral-500"><span className="text-brand">{t('articles.preview.home')}</span><span>{t('articles.preview.sections')}</span><span>{t('articles.preview.local')}</span><span>{t('articles.preview.saved')}</span><span>{t('articles.preview.profile')}</span></div>
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-lg border border-line bg-white p-3">
                <div className="flex gap-3">
                  {mobileCoverUrl ? <img src={mobileCoverUrl} alt="" className="h-20 w-28 shrink-0 rounded object-cover" /> : <div className="grid h-20 w-28 shrink-0 place-items-center rounded bg-neutral-100 text-[10px] text-muted">{t('articles.preview.image')}</div>}
                  <div className="min-w-0"><p className="text-[10px] font-black uppercase tracking-wider text-brand">{categoryName}</p><p className="mt-0.5 line-clamp-2 text-sm font-bold leading-snug">{form.titleTe || t('articles.preview.title')}</p><p className="mt-1 line-clamp-2 text-[11px] text-muted">{form.summaryTe || t('articles.preview.summary')}</p></div>
                </div>
              </div>
            )}
            {previewMode === 'mobile' && form.sendPush ? (
              <div className="mt-3 rounded-lg bg-neutral-900 p-2.5 text-white" data-push-preview>
                <p className="flex items-center justify-between text-[9px] font-bold text-white/60"><span>📰 {t('articles.preview.siteName')} · {t('articles.preview.now')}</span><span>{form.isBreaking ? t('articles.preview.push') : t('articles.preview.notification')}</span></p>
                <p className="mt-1 line-clamp-2 text-xs font-black">{form.isBreaking ? '🔴 ' + t('articles.preview.breakingPrefix') : ''}{form.titleTe || t('articles.preview.headline')}</p>
                <p className="mt-0.5 line-clamp-2 text-[10px] text-white/70">{shortSummary || t('articles.preview.summaryShort')}</p>
              </div>
            ) : null}
            <p className="mt-2 text-[10px] text-muted">{dt(form.publishedAt || new Date())}</p>
          </Card>
        </aside>
      </div>
      <MediaPicker open={picker === 'image'} title={t('articles.chooseMainTitle')} onClose={() => setPicker(null)} onSelect={(media) => { setImage(media); set('imageId', media.id); }} />
      <MediaPicker open={picker === 'mobile'} title={t('articles.chooseMobileTitle')} onClose={() => setPicker(null)} onSelect={(media) => setMobileImage(media)} />
    </div>
  );
}
