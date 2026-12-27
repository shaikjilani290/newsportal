'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { currentUser, logout } from '@/lib/client-api';
import type { AuthUser } from '@/lib/types';
import {
  BarChart3, Bell, Building2, CreditCard, FileText, Gauge, Globe, HeartPulse, Layers, ListChecks,
  Lock, Receipt, ScrollText, Server, Settings, ShieldAlert, ShieldCheck, Sparkles, UserCircle, Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const nav = [
  { href: '/superadmin', label: 'Overview', icon: Gauge },
  { href: '/superadmin/onboarding', label: 'Onboarding', icon: Sparkles },
  { href: '/superadmin/tenants', label: 'Tenants', icon: Building2 },
  { href: '/superadmin/domains', label: 'Domains', icon: Globe },
  { href: '/superadmin/ssl', label: 'SSL certificates', icon: Lock },
  { href: '/superadmin/subscriptions', label: 'Subscriptions', icon: Layers },
  { href: '/superadmin/plans', label: 'Plans & coupons', icon: CreditCard },
  { href: '/superadmin/invoices', label: 'Invoices', icon: FileText },
  { href: '/superadmin/payments', label: 'Payments', icon: Receipt },
  { href: '/superadmin/revenue', label: 'Revenue', icon: Wallet },
  { href: '/superadmin/hosting', label: 'Hosting & storage', icon: Server },
  { href: '/superadmin/users', label: 'Users', icon: UserCircle },
  { href: '/superadmin/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/superadmin/notifications', label: 'Notifications', icon: Bell },
  { href: '/superadmin/jobs', label: 'Jobs & queue', icon: ListChecks },
  { href: '/superadmin/audit', label: 'Audit log', icon: ScrollText },
  { href: '/superadmin/system', label: 'System health', icon: HeartPulse },
  { href: '/superadmin/settings', label: 'Platform settings', icon: Settings },
];

export function SuperadminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    currentUser().then((u) => {
      setUser(u);
      setLoading(false);
      if (!u) router.replace('/login?next=' + encodeURIComponent(pathname));
      else if (u.role !== 'super_admin') setDenied(true);
    });
  }, [pathname, router]);
  async function signOut() { await logout().catch(() => undefined); router.push('/login'); }

  if (loading) return <div className="grid min-h-screen place-items-center bg-[#0f1115] text-white"><div className="h-8 w-8 animate-spin rounded-full border-4 border-white/30 border-t-white" /><span className="sr-only">Loading platform console...</span></div>;
  if (!user) return null;
  if (user.role !== 'super_admin' || denied) {
    return <div className="grid min-h-screen place-items-center bg-[#0f1115] p-6 text-center text-white"><div><ShieldAlert className="mx-auto text-amber-400" size={40} /><p className="mt-3 text-lg font-bold">Access denied — platform administrators only.</p><Link href="/" className="mt-4 inline-block rounded bg-white/10 px-4 py-2 text-sm">Back to site</Link></div></div>;
  }
  const current = nav.find((item) => item.href !== '/superadmin' && pathname.startsWith(item.href));

  return (
    <div className="min-h-screen bg-[#0f1115] text-white">
      <aside className="fixed inset-y-0 left-0 hidden w-60 overflow-y-auto border-r border-white/10 bg-[#151922] md:block">
        <div className="flex h-16 items-center gap-2 border-b border-white/10 px-4"><ShieldCheck className="text-emerald-400" size={20} /><span className="font-black">Spot News Platform</span><span className="ml-auto rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold">SUPER</span></div>
        <nav className="space-y-0.5 p-3 pb-28">{nav.map((item) => { const active = item.href === '/superadmin' ? pathname === '/superadmin' : pathname.startsWith(item.href); return <Link key={item.href} href={item.href} className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm text-white/70 hover:bg-white/10 hover:text-white', active && 'bg-emerald-600/20 text-emerald-300')}><item.icon size={16} />{item.label}</Link>; })}</nav>
        <div className="fixed bottom-0 left-0 w-60 border-t border-white/10 bg-[#151922] p-3"><p className="truncate text-xs font-semibold">{user.name}</p><p className="truncate text-[10px] text-white/40">{user.email}</p><button onClick={signOut} className="mt-2 w-full rounded border border-white/10 py-1.5 text-xs hover:bg-white/10">Log out</button></div>
      </aside>
      <div className="md:pl-60">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#151922]">
          <div className="flex h-16 items-center justify-between px-4 md:px-5">
            <div className="flex items-center gap-3 text-sm"><ShieldCheck className="text-emerald-400 md:hidden" size={18} /><span className="font-semibold md:hidden">Spot News</span><span className="hidden text-white/60 md:inline">{current?.label ?? 'Overview'}</span></div>
            <div className="flex items-center gap-3"><span className="hidden rounded-full bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-300 sm:inline">ENGLISH · PLATFORM</span><button onClick={signOut} className="rounded border border-white/10 px-2.5 py-1 text-xs text-white/70 hover:bg-white/10 md:hidden">Log out</button></div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2 md:hidden">{nav.map((item) => { const active = item.href === '/superadmin' ? pathname === '/superadmin' : pathname.startsWith(item.href); return <Link key={item.href} href={item.href} className={cn('whitespace-nowrap rounded px-2.5 py-1 text-xs text-white/60', active && 'bg-emerald-600/25 text-emerald-300')}>{item.label}</Link>; })}</nav>
        </header>
        <main className="p-4 md:p-6" data-superadmin-locale="en">{children}</main>
      </div>
    </div>
  );
}

export function Panel({ title, children, className, action }: { title?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return <section className={cn('rounded-lg border border-white/10 bg-[#151922]', className)}>{title ? <header className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3"><h2 className="text-sm font-bold">{title}</h2>{action}</header> : null}<div className="p-4">{children}</div></section>;
}

export function Metric({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: 'good' | 'warn' | 'bad' }) {
  const color = tone === 'good' ? 'text-emerald-400' : tone === 'warn' ? 'text-amber-400' : tone === 'bad' ? 'text-red-400' : 'text-white';
  return <div className="rounded-lg border border-white/10 bg-[#151922] p-4"><p className="text-[11px] uppercase tracking-wider text-white/40">{label}</p><p className={cn('mt-1 text-2xl font-black', color)}>{value}</p>{hint ? <p className="mt-1 text-[11px] text-white/40">{hint}</p> : null}</div>;
}

export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-black md:text-3xl">{title}</h1>{subtitle ? <p className="mt-1 text-sm text-white/50">{subtitle}</p> : null}</div>{actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}</div>;
}

export function Notice({ error, notice }: { error?: string; notice?: string }) {
  return <>{error ? <div className="mb-4 rounded border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200" role="alert">{error}</div> : null}{notice ? <div className="mb-4 rounded border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</div> : null}</>;
}

export function DarkTable({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: boolean }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="text-[10px] uppercase tracking-wider text-white/40"><tr>{head.map((label) => <th key={label} className="px-3 py-2 first:pl-0">{label}</th>)}</tr></thead><tbody className="divide-y divide-white/10">{children}{empty ? <tr><td colSpan={head.length} className="py-10 text-center text-sm text-white/40">No records found.</td></tr> : null}</tbody></table></div>;
}
