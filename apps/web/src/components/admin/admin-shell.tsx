'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { currentUser, logout } from '@/lib/client-api';
import type { AuthUser } from '@/lib/types';
import {
  BarChart3, BookOpen, FileText, Image as ImageIcon, LayoutDashboard, LogOut, Menu,
  MessageSquare, Megaphone, Newspaper, Radio, Settings, Smartphone, Tags, Users, X, Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const nav = [
  { href: '/admin', label: 'డాష్‌బోర్డ్', icon: LayoutDashboard },
  { href: '/admin/articles', label: 'వార్తలు', icon: FileText },
  { href: '/admin/spot', label: 'స్పాట్ న్యూస్', icon: Radio },
  { href: '/admin/epaper', label: 'ఈ-పేపర్', icon: BookOpen },
  { href: '/admin/media', label: 'మీడియా', icon: ImageIcon },
  { href: '/admin/comments', label: 'వ్యాఖ్యలు', icon: MessageSquare },
  { href: '/admin/categories', label: 'విభాగాలు, జిల్లాలు', icon: Tags },
  { href: '/admin/pages', label: 'పేజీలు, మెనూ', icon: Newspaper },
  { href: '/admin/ads', label: 'ప్రకటనలు', icon: Megaphone },
  { href: '/admin/push', label: 'పుష్ నోటిఫికేషన్', icon: Smartphone },
  { href: '/admin/users', label: 'సిబ్బంది', icon: Users },
  { href: '/admin/subscriptions', label: 'సబ్‌స్క్రిప్షన్లు', icon: Zap },
{ href: '/admin/analytics', label: 'విశ్లేషణలు', icon: BarChart3 },
  { href: '/admin/settings', label: 'సెట్టింగ్స్', icon: Settings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  useEffect(() => { currentUser().then((u) => { setUser(u); setLoading(false); if (!u) router.replace('/login?next=' + encodeURIComponent(pathname)); }); }, [pathname, router]);
  useEffect(() => { setOpen(false); }, [pathname]);
  async function signOut() { await logout().catch(() => undefined); router.push('/login'); router.refresh(); }
  if (loading) return <div className="grid min-h-screen place-items-center bg-[#f6f2e9]"><div className="text-center"><div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" /><p className="mt-3 text-sm text-muted">న్యూస్‌రూమ్ లోడ్ అవుతోంది...</p></div></div>;
  if (!user) return null;
  return (
    <div className="min-h-screen bg-[#f4f0e8]">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-white px-3 md:hidden">
        <button onClick={() => setOpen(true)} aria-label="మెనూ"><Menu size={22} /></button>
        <Link href="/admin" className="font-black text-brand">న్యూస్‌రూమ్</Link>
        <Link href="/" className="text-xs text-muted">సైట్</Link>
      </header>
      <aside className={cn('fixed inset-y-0 left-0 z-50 w-64 overflow-y-auto border-r border-line bg-[#1b1712] text-white transition-transform md:translate-x-0', open ? 'translate-x-0' : '-translate-x-full')}>
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4"><Link href="/admin" className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded bg-brand font-black">వా</span><span className="font-black">న్యూస్‌రూమ్</span></Link><button className="md:hidden" onClick={() => setOpen(false)} aria-label="మూసివేయండి"><X size={20} /></button></div>
        <nav className="space-y-0.5 p-3">{nav.map((item) => { const active = item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href); return <Link key={item.href} href={item.href} className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white', active && 'bg-brand text-white hover:bg-brand')}><item.icon size={17} />{item.label}</Link>; })}</nav>
        <div className="mx-3 mt-4 border-t border-white/10 pt-3"><Link href="/superadmin" className="flex items-center gap-2 rounded px-3 py-2 text-xs text-white/50 hover:bg-white/10"><BarChart3 size={14} /> ప్లాట్‌ఫారమ్ యాజమాన్యం</Link></div>
        <div className="sticky bottom-0 mt-8 border-t border-white/10 bg-[#1b1712] p-3"><div className="flex items-center gap-2 rounded p-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-xs font-bold">{(user.name ?? 'U')[0]}</span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{user.name}</p><p className="truncate text-[10px] text-white/50">{user.role.replaceAll('_', ' ')}</p></div><button onClick={signOut} title="లాగ్ అవుట్" className="rounded p-1.5 hover:bg-white/10"><LogOut size={15} /></button></div></div>
      </aside>
      {open ? <button className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setOpen(false)} aria-label="మూసివేయండి" /> : null}
      <div className="md:pl-64"><div className="hidden h-14 items-center justify-between border-b border-line bg-white px-6 md:flex"><div className="flex items-center gap-2 text-sm"><span className="font-semibold">న్యూస్‌రూమ్</span><span className="text-muted">/</span><span className="text-muted">{nav.find((n) => n.href !== '/admin' && pathname.startsWith(n.href))?.label ?? 'డాష్‌బోర్డ్'}</span></div><div className="flex items-center gap-3"><Link href="/" target="_blank" className="text-xs font-semibold text-muted hover:text-brand">సైట్ చూడండి ↗</Link><span className="rounded-full bg-green-50 px-2 py-1 text-[10px] font-bold text-green-700">లైవ్</span></div></div><main className="p-4 md:p-6">{children}</main></div>
    </div>
  );
}