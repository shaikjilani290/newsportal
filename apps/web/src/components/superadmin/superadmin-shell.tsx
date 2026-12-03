'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { currentUser, logout } from '@/lib/client-api';
import type { AuthUser } from '@/lib/types';
import { BarChart3, Building2, CreditCard, Gauge, ListChecks, ScrollText, Server, ShieldAlert, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

const nav = [
  { href: '/superadmin', label: 'అవలోకనం', icon: Gauge },
  { href: '/superadmin/tenants', label: 'ప్రచురణలు', icon: Building2 },
  { href: '/superadmin/analytics', label: 'విశ్లేషణలు', icon: BarChart3 },
  { href: '/superadmin/plans', label: 'ప్లాన్లు', icon: CreditCard },
  { href: '/superadmin/jobs', label: 'జాబ్‌లు, క్యూ', icon: ListChecks },
  { href: '/superadmin/audit', label: 'ఆడిట్ లాగ్', icon: ScrollText },
  { href: '/superadmin/system', label: 'వ్యవస్థ ఆరోగ్యం', icon: Server },
];

export function SuperadminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    currentUser().then((u) => {
      setUser(u);
      setLoading(false);
      if (!u) router.replace('/login?next=' + encodeURIComponent(pathname));
      else if (u.role !== 'super_admin') setError('ఈ ప్రాంతం ప్లాట్‌ఫారమ్ నిర్వాహకులకు మాత్రమే.');
    });
  }, [pathname, router]);
  async function signOut() { await logout().catch(() => undefined); router.push('/login'); }
  if (loading) return <div className="grid min-h-screen place-items-center bg-[#0f1115] text-white"><div className="h-8 w-8 animate-spin rounded-full border-4 border-white/30 border-t-white" /></div>;
  if (!user) return null;
  if (user.role !== 'super_admin' || error) return <div className="grid min-h-screen place-items-center bg-[#0f1115] p-6 text-center text-white"><div><ShieldAlert className="mx-auto text-amber-400" size={40} /><p className="mt-3 text-lg font-bold">{error || 'ప్రవేశం నిరాకరించబడింది'}</p><Link href="/" className="mt-4 inline-block rounded bg-white/10 px-4 py-2 text-sm">వెనుకకు</Link></div></div>;
  return (
    <div className="min-h-screen bg-[#0f1115] text-white">
      <aside className="fixed inset-y-0 left-0 hidden w-60 border-r border-white/10 bg-[#151922] md:block">
        <div className="flex h-16 items-center gap-2 border-b border-white/10 px-4"><ShieldCheck className="text-emerald-400" size={20} /><span className="font-black">ప్లాట్‌ఫారమ్</span><span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold">SUPER</span></div>
        <nav className="space-y-0.5 p-3">{nav.map((item) => { const active = item.href === '/superadmin' ? pathname === '/superadmin' : pathname.startsWith(item.href); return <Link key={item.href} href={item.href} className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm text-white/70 hover:bg-white/10 hover:text-white', active && 'bg-emerald-600/20 text-emerald-300')}><item.icon size={16} />{item.label}</Link>; })}</nav>
        <div className="absolute inset-x-0 bottom-0 border-t border-white/10 p-3"><p className="truncate text-xs font-semibold">{user.name}</p><p className="truncate text-[10px] text-white/40">{user.email}</p><button onClick={signOut} className="mt-2 w-full rounded border border-white/10 py-1.5 text-xs hover:bg-white/10">లాగ్ అవుట్</button></div>
      </aside>
      <div className="md:pl-60">
        <header className="flex h-16 items-center justify-between border-b border-white/10 bg-[#151922] px-5">
          <div className="flex items-center gap-3 text-sm"><ShieldCheck className="text-emerald-400 md:hidden" size={18} /><span className="text-white/60">{nav.find((n) => n.href !== '/superadmin' && pathname.startsWith(n.href))?.label ?? 'అవలోకనం'}</span></div>
          <div className="flex items-center gap-3"><Link href="/admin" className="text-xs text-white/60 hover:text-white">ప్రచురణ డాష్‌బోర్డ్ →</Link><span className="rounded-full bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-300">PLATFORM</span></div>
        </header>
        <main className="p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}

export function Panel({ title, children, className, action }: { title?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return <section className={cn('rounded-lg border border-white/10 bg-[#151922]', className)}>{title ? <header className="flex items-center justify-between border-b border-white/10 px-4 py-3"><h2 className="text-sm font-bold">{title}</h2>{action}</header> : null}<div className="p-4">{children}</div></section>;
}

export function Metric({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: 'good' | 'warn' | 'bad' }) {
  const color = tone === 'good' ? 'text-emerald-400' : tone === 'warn' ? 'text-amber-400' : tone === 'bad' ? 'text-red-400' : 'text-white';
  return <div className="rounded-lg border border-white/10 bg-[#151922] p-4"><p className="text-[11px] uppercase tracking-wider text-white/40">{label}</p><p className={cn('mt-1 text-2xl font-black', color)}>{value}</p>{hint ? <p className="mt-1 text-[11px] text-white/40">{hint}</p> : null}</div>;
}