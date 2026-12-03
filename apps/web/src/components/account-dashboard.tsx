'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, currentUser, logout } from '@/lib/client-api';
import type { AuthUser, ArticleSummary } from '@/lib/types';
import { articleHref, initials, timeAgo } from '@/lib/format';
import { BadgeCheck, Bookmark, History, LogOut, Settings, User } from 'lucide-react';

interface BookmarkRow { id: string; article: ArticleSummary }
interface HistoryRow { id: string; article: ArticleSummary; progress: number; viewedAt: string }

export function AccountDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'bookmarks' | 'history' | 'profile'>('bookmarks');
  const [bookmarks, setBookmarks] = useState<BookmarkRow[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    currentUser().then(async (u) => {
      setUser(u);
      if (u) {
        setName(u.name);
        const [b, h] = await Promise.allSettled([api<BookmarkRow[]>('/reader/bookmarks'), api<HistoryRow[]>('/reader/history')]);
        if (b.status === 'fulfilled') setBookmarks(Array.isArray(b.value) ? b.value : []);
        if (h.status === 'fulfilled') setHistory(Array.isArray(h.value) ? h.value : []);
      }
      setLoading(false);
    });
  }, []);
  async function saveName() {
    try { const result = await api<{ user?: AuthUser }>('/reader/profile', { method: 'PATCH', body: JSON.stringify({ name }) }); setNotice('పేరు నవీకరించబడింది'); if (result.user) setUser(result.user); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'విఫలమైంది'); }
  }
  async function signOut() { await logout().catch(() => undefined); router.push('/'); router.refresh(); }
  if (loading) return <div className="container-shell py-16"><div className="skeleton mx-auto h-48 max-w-xl rounded-lg" /></div>;
  if (!user) return (
    <div className="container-shell py-16 text-center"><User className="mx-auto text-brand" size={34} /><h1 className="mt-3 text-2xl font-black">లాగిన్ అవసరం</h1><p className="mt-1 text-sm text-muted">మీ బుక్‌మార్క్‌లు, చరిత్ర చూడటానికి సైన్ ఇన్ చేయండి.</p><Link href="/login" className="mt-5 inline-block rounded bg-brand px-5 py-2.5 font-bold text-white">లాగిన్</Link></div>
  );
  return (
    <div className="container-shell py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div className="flex items-center gap-3"><span className="grid h-14 w-14 place-items-center rounded-full bg-brand text-lg font-black text-white">{initials(user.name)}</span><div><h1 className="text-2xl font-black">{user.name}</h1><p className="text-sm text-muted">{user.email}</p></div></div>
        <div className="flex gap-2"><Link href="/subscribe" className="flex items-center gap-1 rounded bg-brand px-3 py-2 text-sm font-semibold text-white"><BadgeCheck size={15} /> ప్రీమియం</Link><Link href="/admin" className="rounded border border-line bg-white px-3 py-2 text-sm font-semibold">న్యూస్‌రూమ్</Link><button onClick={signOut} className="flex items-center gap-1 rounded border border-line bg-white px-3 py-2 text-sm font-semibold"><LogOut size={15} /> నిష్క్రమించండి</button></div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[240px_1fr]">
        <nav className="space-y-1">
          <button onClick={() => setTab('bookmarks')} className={'flex w-full items-center gap-2 rounded px-3 py-2.5 text-sm font-semibold ' + (tab === 'bookmarks' ? 'bg-brand text-white' : 'bg-white')}><Bookmark size={16} /> బుక్‌మార్క్‌లు</button>
          <button onClick={() => setTab('history')} className={'flex w-full items-center gap-2 rounded px-3 py-2.5 text-sm font-semibold ' + (tab === 'history' ? 'bg-brand text-white' : 'bg-white')}><History size={16} /> చదివినవి</button>
          <button onClick={() => setTab('profile')} className={'flex w-full items-center gap-2 rounded px-3 py-2.5 text-sm font-semibold ' + (tab === 'profile' ? 'bg-brand text-white' : 'bg-white')}><Settings size={16} /> ప్రొఫైల్</button>
        </nav>
        <section className="rounded-lg border border-line bg-white p-5">
          {tab === 'bookmarks' ? <><h2 className="text-lg font-black">మీ బుక్‌మార్క్‌లు</h2><div className="mt-3 divide-y divide-line">{bookmarks.map((row) => row.article ? <Link key={row.id} href={articleHref(row.article)} className="block py-3"><p className="font-semibold leading-6 hover:text-brand">{row.article.titleTe}</p><p className="mt-1 text-xs text-muted">{timeAgo(row.article.publishedAt)}</p></Link> : null)}{!bookmarks.length ? <p className="py-8 text-sm text-muted">ఇంకా బుక్‌మార్క్‌లు లేవు.</p> : null}</div></> : null}
          {tab === 'history' ? <><h2 className="text-lg font-black">చదివిన వార్తలు</h2><div className="mt-3 divide-y divide-line">{history.map((row) => row.article ? <Link key={row.id} href={articleHref(row.article)} className="block py-3"><p className="font-semibold leading-6 hover:text-brand">{row.article.titleTe}</p><div className="mt-1 flex items-center gap-2 text-xs text-muted"><span>{timeAgo(row.viewedAt)}</span><span>·</span><span>{Math.round(row.progress)}% పూర్తి</span></div></Link> : null)}{!history.length ? <p className="py-8 text-sm text-muted">చరిత్ర ఖాళీగా ఉంది.</p> : null}</div></> : null}
          {tab === 'profile' ? <><h2 className="text-lg font-black">ప్రొఫైల్</h2><label className="mt-4 block text-xs font-bold uppercase tracking-wider text-muted">పేరు</label><input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full max-w-md rounded border border-line px-3 py-2.5 outline-none focus:border-brand" /><label className="mt-4 block text-xs font-bold uppercase tracking-wider text-muted">ఇమెయిల్</label><input disabled value={user.email} className="mt-1 w-full max-w-md rounded border border-line bg-paper px-3 py-2.5 text-muted" /><button onClick={saveName} className="mt-4 rounded bg-brand px-4 py-2 text-sm font-bold text-white">సేవ్ చేయండి</button>{notice ? <p className="mt-2 text-xs text-brand">{notice}</p> : null}</> : null}
        </section>
      </div>
    </div>
  );
}