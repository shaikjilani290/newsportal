'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Button, Card, ErrorBox, Input, PageHeader, Select, Spinner, StatusBadge, Textarea } from '@/components/admin/ui';
import { useI18n } from '@/components/admin/i18n-provider';
import { Zap } from 'lucide-react';

interface Spot { id: string; headlineTe: string; summaryTe: string; status: string; isBreaking: boolean; createdAt: string; publishedAt: string | null; rejectionReason: string | null; videoUrl: string | null }
interface Category { id: string; nameTe: string }

export default function SpotPage() {
  const { t, dt } = useI18n();
  const [items, setItems] = useState<Spot[]>([]); const [categories, setCategories] = useState<Category[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [headline, setHeadline] = useState(''); const [summary, setSummary] = useState(''); const [categoryId, setCategoryId] = useState(''); const [breaking, setBreaking] = useState(false); const [submitting, setSubmitting] = useState(false);
  const load = useCallback(async () => { setLoading(true); try { setItems(await api<Spot[]>('/admin/spot-news')); } catch (e) { setError(e instanceof Error ? e.message : t('common.loadFailed')); } finally { setLoading(false); } }, [t]);
  useEffect(() => { load(); api<Category[]>('/admin/categories').then(setCategories).catch(() => undefined); }, []);
  async function create(e: React.FormEvent) {
    e.preventDefault(); setSubmitting(true); setError('');
    try { await api('/admin/spot-news', { method: 'POST', body: JSON.stringify({ headlineTe: headline, summaryTe: summary, categoryId, isBreaking: breaking, publishNow: true }) }); setHeadline(''); setSummary(''); load(); }
    catch (err) { setError(err instanceof Error ? err.message : t('spot.createFailed')); } finally { setSubmitting(false); }
  }
  async function moderate(id: string, action: 'approve' | 'reject') {
    try { await api('/admin/spot-news/' + id + '/' + action, { method: 'POST', body: JSON.stringify({ reason: action === 'reject' ? 'Not verified' : undefined }) }); load(); }
    catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); }
  }
  return (
    <div>
      <PageHeader title={t('spot.title')} subtitle={t('spot.subtitle')} />
      {error ? <ErrorBox message={error} /> : null}
      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        <Card className="h-fit p-4"><h2 className="flex items-center gap-1 font-black"><Zap size={16} className="text-red-600" /> {t('spot.new')}</h2><form onSubmit={create} className="mt-3 space-y-3"><Input label={t('spot.headline')} required minLength={3} maxLength={300} value={headline} onChange={(e) => setHeadline(e.target.value)} /><Textarea label={t('spot.summary')} required minLength={20} maxLength={1500} rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder={t('spot.summaryPlaceholder')} /><Select label={t('spot.category')} required value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">{t('articles.choose')}</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.nameTe}</option>)}</Select><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={breaking} onChange={(e) => setBreaking(e.target.checked)} /> {t('spot.breaking')}</label><Button type="submit" disabled={submitting || !categoryId} className="w-full">{submitting ? t('spot.submitting') : t('spot.submit')}</Button></form></Card>
        <div>{loading ? <Spinner /> : <div className="space-y-3">{items.map((s) => <Card key={s.id} className="p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div className="flex items-center gap-2"><StatusBadge status={s.status} />{s.isBreaking ? <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">{t('articles.breaking')}</span> : null}<span className="text-[11px] text-muted">{dt(s.createdAt)}</span></div>{s.status === 'pending' ? <div className="flex gap-1"><Button variant="secondary" onClick={() => moderate(s.id, 'approve')}>{t('spot.approve')}</Button><Button variant="danger" onClick={() => moderate(s.id, 'reject')}>{t('spot.reject')}</Button></div> : null}</div><h3 className="mt-2 text-lg font-bold">{s.headlineTe}</h3><p className="mt-1 text-sm leading-6 text-muted">{s.summaryTe}</p>{s.rejectionReason ? <p className="mt-1 text-xs text-red-700">{t('spot.reason', { reason: s.rejectionReason })}</p> : null}</Card>)}{!items.length ? <p className="rounded-lg border border-dashed border-line bg-white py-14 text-center text-sm text-muted">{t('spot.empty')}</p> : null}</div>}</div>
      </div>
    </div>
  );
}
