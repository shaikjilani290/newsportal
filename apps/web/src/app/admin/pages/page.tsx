'use client';
import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { api } from '@/lib/client-api';
import { Button, Card, ErrorBox, Input, PageHeader, Spinner } from '@/components/admin/ui';
import { useI18n } from '@/components/admin/i18n-provider';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';

const RichEditor = dynamic(() => import('@/components/admin/rich-editor'), { ssr: false, loading: () => <div className="skeleton h-64 rounded" /> });
interface PageItem { id: string; slug: string; titleTe: string; titleEn: string | null; bodyTe: string; bodyEn: string | null; isPublished: boolean }
interface MenuItem { labelTe: string; labelEn?: string; url: string; sortOrder: number; isActive: boolean }
interface Menu { id: string; name: string; location: string; items: MenuItem[]; isActive: boolean }

export default function PagesMenusPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<'pages' | 'header' | 'footer'>('pages');
  const [pages, setPages] = useState<PageItem[]>([]); const [, setMenus] = useState<Menu[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<PageItem | null>(null); const [show, setShow] = useState(false); const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ slug: '', titleTe: '', titleEn: '', bodyTe: '', isPublished: true });
  const [items, setItems] = useState<MenuItem[]>([]); const [menuName, setMenuName] = useState('Main menu');
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, m] = await Promise.all([api<PageItem[]>('/admin/site/pages'), api<Menu[]>('/admin/site/menus')]);
      setPages(p); setMenus(m);
      const loc = tab === 'footer' ? 'footer' : 'header';
      const menu = m.find((x) => x.location === loc);
      setItems(menu?.items ?? []); setMenuName(menu?.name ?? (loc === 'footer' ? 'Footer' : 'Main menu'));
    } catch (e) { setError(e instanceof Error ? e.message : t('common.loadFailed')); } finally { setLoading(false); }
  }, [tab, t]);
  useEffect(() => { load(); }, [tab]);
  function blank() { setEditing(null); setForm({ slug: '', titleTe: '', titleEn: '', bodyTe: '', isPublished: true }); setShow(true); }
  function edit(page: PageItem) { setEditing(page); setForm({ slug: page.slug, titleTe: page.titleTe, titleEn: page.titleEn ?? '', bodyTe: page.bodyTe, isPublished: page.isPublished }); setShow(true); }
  async function savePage(e: React.FormEvent) { e.preventDefault(); setSaving(true); setError(''); try { await api(editing ? '/admin/site/pages/' + editing.id : '/admin/site/pages', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(form) }); setShow(false); await load(); } catch (err) { setError(err instanceof Error ? err.message : t('common.saveFailed')); } finally { setSaving(false); } }
  async function removePage(id: string) { if (!window.confirm(t('pages.deleteConfirm'))) return; try { await api('/admin/site/pages/' + id, { method: 'DELETE' }); await load(); } catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); } }
  async function saveMenu() { setSaving(true); setError(''); try { await api('/admin/site/menus', { method: 'POST', body: JSON.stringify({ name: menuName, location: tab, items: items.map((item, index) => ({ ...item, sortOrder: index })), isActive: true }) }); setNotice(t('pages.menuSaved')); await load(); } catch (e) { setError(e instanceof Error ? e.message : t('common.saveFailed')); } finally { setSaving(false); } }
  function addItem() { setItems([...items, { labelTe: '', url: '/', sortOrder: items.length, isActive: true }]); }
  function updateItem(index: number, patch: Partial<MenuItem>) { setItems(items.map((item, i) => i === index ? { ...item, ...patch } : item)); }
  function move(index: number, delta: number) { const next = [...items]; const target = index + delta; if (target < 0 || target >= next.length) return; [next[index], next[target]] = [next[target], next[index]]; setItems(next); }
  const tabs: Array<{ key: 'pages' | 'header' | 'footer'; label: string }> = [{ key: 'pages', label: t('pages.pagesTab') }, { key: 'header', label: t('pages.headerMenu') }, { key: 'footer', label: t('pages.footerMenu') }];
  return (
    <div>
      <PageHeader title={t('pages.title')} subtitle={t('pages.subtitle')} actions={tab === 'pages' ? <Button onClick={blank}><Plus size={15} className="mr-1 inline" />{t('pages.newPage')}</Button> : null} />
      {error ? <ErrorBox message={error} /> : null}{notice ? <div className="mb-3 rounded border border-green-200 bg-green-50 p-2 text-sm text-green-800">{notice}</div> : null}
      <div className="mb-4 flex gap-1 border-b border-line">{tabs.map((item) => <button key={item.key} onClick={() => setTab(item.key)} className={'border-b-2 px-4 py-2 text-sm font-bold ' + (tab === item.key ? 'border-brand text-brand' : 'border-transparent text-muted')}>{item.label}</button>)}</div>
      {loading ? <Spinner /> : tab === 'pages' ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{pages.map((p) => <Card key={p.id} className="p-4"><div className="flex items-start justify-between gap-2"><div><h3 className="font-bold">{p.titleTe}</h3><p className="text-[11px] text-muted">/pages/{p.slug}</p></div><span className={'rounded px-2 py-0.5 text-[10px] font-bold ' + (p.isPublished ? 'bg-green-100 text-green-700' : 'bg-neutral-200 text-neutral-600')}>{p.isPublished ? t('pages.published') : t('pages.draft')}</span></div><div className="mt-3 flex gap-1"><Button variant="secondary" onClick={() => edit(p)}>{t('pages.edit')}</Button><Button variant="danger" onClick={() => removePage(p.id)}>{t('common.delete')}</Button></div></Card>)}{!pages.length ? <p className="col-span-full rounded border border-dashed bg-white p-10 text-center text-sm text-muted">{t('pages.noPages')}</p> : null}</div> : (
        <Card className="max-w-3xl p-4"><div className="flex flex-wrap items-end justify-between gap-3"><Input label={t('pages.menuName')} value={menuName} onChange={(e) => setMenuName(e.target.value)} /><Button onClick={saveMenu} disabled={saving}>{t('pages.saveMenu')}</Button></div><div className="mt-4 space-y-2">{items.map((item, index) => <div key={index} className="grid gap-2 rounded border border-line p-2 sm:grid-cols-[1fr_1fr_auto]"><Input placeholder={t('pages.teluguLabel')} value={item.labelTe} onChange={(e) => updateItem(index, { labelTe: e.target.value })} /><Input placeholder="/url" value={item.url} onChange={(e) => updateItem(index, { url: e.target.value })} /><div className="flex gap-1"><button onClick={() => move(index, -1)} className="rounded p-2 hover:bg-neutral-100" aria-label={t('pages.up')}><ArrowUp size={14} /></button><button onClick={() => move(index, 1)} className="rounded p-2 hover:bg-neutral-100" aria-label={t('pages.down')}><ArrowDown size={14} /></button><button onClick={() => setItems(items.filter((_, i) => i !== index))} className="rounded p-2 text-neutral-400 hover:text-red-700" aria-label={t('common.delete')}><Trash2 size={14} /></button></div></div>)}</div><Button variant="secondary" onClick={addItem} className="mt-3"><Plus size={14} className="mr-1 inline" />{t('pages.addItem')}</Button><p className="mt-3 text-[11px] text-muted">{t('pages.menuNote')}</p></Card>
      )}
      {show ? <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/40 p-4"><form onSubmit={savePage} className="mx-auto my-6 w-full max-w-3xl rounded-lg bg-white p-5"><h2 className="text-lg font-black">{editing ? t('pages.editPage') : t('pages.newPageTitle')}</h2><div className="mt-4 space-y-3"><div className="grid gap-3 sm:grid-cols-2"><Input label={t('pages.teluguTitle')} required value={form.titleTe} onChange={(e) => setForm({ ...form, titleTe: e.target.value })} /><Input label={t('pages.englishTitle')} value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} /></div><Input label="Slug" required pattern="[a-z0-9-]+" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} placeholder="about-us" /><div><span className="mb-1 block text-xs font-bold uppercase text-muted">{t('pages.pageContent')}</span><RichEditor value={form.bodyTe} onChange={(html) => setForm({ ...form, bodyTe: html })} /></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} /> {t('pages.publishLabel')}</label></div><div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setShow(false)}>{t('common.cancel')}</Button><Button type="submit" disabled={saving}>{saving ? t('common.saving') : t('common.save')}</Button></div></form></div> : null}
    </div>
  );
}
