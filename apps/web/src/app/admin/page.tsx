'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/client-api';
import { Card, PageHeader, Spinner, StatusBadge } from '@/components/admin/ui';
import { useI18n } from '@/components/admin/i18n-provider';
import { FileText, Users, Eye, MessageSquare, Plus, ArrowRight, Radio, BookOpen, Image as ImageIcon, Bell, Settings } from 'lucide-react';

interface Dashboard { counts: { articles: number; published: number; drafts: number; review: number; users: number; comments: number; pendingComments: number; subscribers: number; media: number }; views: { total: number; today: number }; recent: Array<{ id: string; titleTe: string; status: string; updatedAt: string; views: number }>; pending: Array<{ id: string; titleTe: string; status: string }> }

export default function AdminDashboard() {
  const { t, n, d } = useI18n();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<Dashboard>('/admin/articles/dashboard').then(setData).catch((e) => setError(e.message)); }, []);
  if (error) return <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>;
  if (!data) return <Spinner />;
  const stats = [
    { key: 'dashboard.stats.articles', value: data.counts.articles, icon: FileText, color: 'text-blue-700 bg-blue-50' },
    { key: 'dashboard.stats.published', value: data.counts.published, icon: FileText, color: 'text-green-700 bg-green-50' },
    { key: 'dashboard.stats.readers', value: data.views.total, icon: Eye, color: 'text-amber-700 bg-amber-50' },
    { key: 'dashboard.stats.subscribers', value: data.counts.subscribers, icon: Users, color: 'text-purple-700 bg-purple-50' },
    { key: 'dashboard.stats.comments', value: data.counts.comments, icon: MessageSquare, color: 'text-pink-700 bg-pink-50' },
    { key: 'dashboard.stats.staff', value: data.counts.users, icon: Users, color: 'text-cyan-700 bg-cyan-50' },
  ] as const;
  return (
    <div>
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitle')} actions={<><Link href="/admin/articles/new" className="flex items-center gap-1.5 rounded bg-brand px-3 py-2 text-sm font-bold text-white"><Plus size={16} /> {t('dashboard.newArticle')}</Link><Link href="/admin/spot" className="flex items-center gap-1.5 rounded border border-line bg-white px-3 py-2 text-sm font-semibold"><Radio size={15} /> {t('dashboard.spot')}</Link></>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">{stats.map((s) => <Card key={s.key} className="p-4"><div className={'mb-3 inline-grid h-9 w-9 place-items-center rounded ' + s.color}><s.icon size={17} /></div><p className="text-2xl font-black">{n(s.value)}</p><p className="mt-0.5 text-[11px] text-muted">{t(s.key)}</p></Card>)}</div>
      <div className="mt-6 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Card><div className="flex items-center justify-between border-b border-line p-4"><h2 className="font-black">{t('dashboard.recent')}</h2><Link href="/admin/articles" className="flex items-center gap-1 text-xs font-semibold text-brand">{t('dashboard.all')} <ArrowRight size={13} /></Link></div><div className="divide-y divide-line">{data.recent.map((a) => <Link key={a.id} href={'/admin/articles/' + a.id} className="flex items-center justify-between gap-3 p-3 hover:bg-neutral-50"><div className="min-w-0"><p className="truncate text-sm font-semibold">{a.titleTe}</p><p className="mt-0.5 text-[11px] text-muted">{d(a.updatedAt)} · {n(a.views ?? 0)} {t('dashboard.views')}</p></div><StatusBadge status={a.status} /></Link>)}{!data.recent.length ? <p className="p-6 text-sm text-muted">{t('dashboard.noArticles')}</p> : null}</div></Card>
        <div className="space-y-4">
          <Card className="p-4"><h2 className="font-black">{t('dashboard.pendingReview')}</h2><p className="mt-1 text-3xl font-black text-amber-600">{data.counts.review}</p>{data.pending.slice(0, 4).map((a) => <Link key={a.id} href={'/admin/articles/' + a.id} className="mt-2 block truncate border-t border-line pt-2 text-xs font-semibold hover:text-brand">{a.titleTe}</Link>)}</Card>
          <Card className="p-4"><h2 className="font-black">{t('dashboard.quickActions')}</h2><div className="mt-3 grid grid-cols-2 gap-2"><Link href="/admin/epaper" className="flex items-center gap-2 rounded border border-line p-2 text-xs font-semibold hover:border-brand"><BookOpen size={15} /> {t('dashboard.epaper')}</Link><Link href="/admin/push" className="flex items-center gap-2 rounded border border-line p-2 text-xs font-semibold hover:border-brand"><Bell size={15} /> {t('dashboard.push')}</Link><Link href="/admin/media" className="flex items-center gap-2 rounded border border-line p-2 text-xs font-semibold hover:border-brand"><ImageIcon size={15} /> {t('dashboard.media')}</Link><Link href="/admin/settings" className="flex items-center gap-2 rounded border border-line p-2 text-xs font-semibold hover:border-brand"><Settings size={15} /> {t('dashboard.settings')}</Link></div></Card>
        </div>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-3"><Link href="/admin/comments" className="rounded-lg border border-line bg-white p-4 hover:border-brand"><p className="text-xs text-muted">{t('dashboard.pendingComments')}</p><p className="text-xl font-black">{data.counts.pendingComments}</p></Link><Link href="/admin/media" className="rounded-lg border border-line bg-white p-4 hover:border-brand"><p className="text-xs text-muted">{t('dashboard.mediaFiles')}</p><p className="text-xl font-black">{data.counts.media}</p></Link><Link href="/admin/articles?status=draft" className="rounded-lg border border-line bg-white p-4 hover:border-brand"><p className="text-xs text-muted">{t('dashboard.drafts')}</p><p className="text-xl font-black">{data.counts.drafts}</p></Link></div>
    </div>
  );
}
