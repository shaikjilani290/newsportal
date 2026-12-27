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
import { useI18n } from '@/components/admin/i18n-provider';
import type { TranslationKey } from '@/lib/i18n';
import { LANGUAGE_OPTIONS } from '@/lib/i18n';

const nav: Array<{ href: string; key: TranslationKey; icon: typeof LayoutDashboard }> = [
  { href: '/admin', key: 'nav.dashboard', icon: LayoutDashboard },
  { href: '/admin/articles', key: 'nav.articles', icon: FileText },
  { href: '/admin/spot', key: 'nav.spot', icon: Radio },
  { href: '/admin/epaper', key: 'nav.epaper', icon: BookOpen },
  { href: '/admin/media', key: 'nav.media', icon: ImageIcon },
  { href: '/admin/comments', key: 'nav.comments', icon: MessageSquare },
  { href: '/admin/categories', key: 'nav.categories', icon: Tags },
  { href: '/admin/pages', key: 'nav.pages', icon: Newspaper },
  { href: '/admin/ads', key: 'nav.ads', icon: Megaphone },
  { href: '/admin/push', key: 'nav.push', icon: Smartphone },
  { href: '/admin/users', key: 'nav.users', icon: Users },
  { href: '/admin/subscriptions', key: 'nav.subscriptions', icon: Zap },
  { href: '/admin/analytics', key: 'nav.analytics', icon: BarChart3 },
  { href: '/admin/settings', key: 'nav.settings', icon: Settings },
];

function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, saving, t } = useI18n();
  return (
    <label className={cn('flex items-center gap-1.5 text-xs', compact ? '' : 'text-muted')} title={t('shell.language')}>
      {compact ? null : <span className="sr-only">{t('shell.language')}</span>}
      <select
        aria-label={t('shell.language')}
        data-testid="dashboard-language-switcher"
        value={language}
        disabled={saving}
        onChange={(e) => { void setLanguage(e.target.value === 'te' ? 'te' : 'en'); }}
        className="rounded border border-line bg-white px-2 py-1.5 text-xs font-semibold outline-none focus:border-brand"
      >
        {LANGUAGE_OPTIONS.map((option) => (
          <option key={option.code} value={option.code}>{option.nativeLabel}</option>
        ))}
      </select>
    </label>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, language, n } = useI18n();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    currentUser().then((u) => { setUser(u); setLoading(false); if (!u) router.replace('/login?next=' + encodeURIComponent(pathname)); });
  }, [pathname, router]);
  useEffect(() => { setOpen(false); }, [pathname]);

  // Keep the server-rendered language in sync after a switch so a hard reload
  // and later logins read the saved preference.
  async function signOut() { await logout().catch(() => undefined); router.push('/login'); router.refresh(); }

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f6f2e9]">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" />
          <p className="mt-3 text-sm text-muted">{t('shell.loading')}</p>
        </div>
      </div>
    );
  }
  if (!user) return null;
  const current = nav.find((item) => item.href !== '/admin' && pathname.startsWith(item.href));
  const roleKey = ('role.' + user.role) as TranslationKey;
  const roleLabel = t(roleKey) === roleKey ? user.role.replaceAll('_', ' ') : t(roleKey);

  return (
    <div className="min-h-screen bg-[#f4f0e8]">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-2 border-b border-line bg-white px-3 md:hidden">
        <button onClick={() => setOpen(true)} aria-label={t('shell.menu')}><Menu size={22} /></button>
        <Link href="/admin" className="font-black text-brand">{t('shell.newsroom')}</Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          <Link href="/" className="text-xs text-muted">{t('shell.site')}</Link>
        </div>
      </header>
      <aside className={cn('fixed inset-y-0 left-0 z-50 w-64 overflow-y-auto border-r border-line bg-[#1b1712] text-white transition-transform md:translate-x-0', open ? 'translate-x-0' : '-translate-x-full')}>
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <Link href="/admin" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded bg-brand font-black">వా</span>
            <span className="font-black">{t('shell.newsroom')}</span>
          </Link>
          <button className="md:hidden" onClick={() => setOpen(false)} aria-label={t('shell.close')}><X size={20} /></button>
        </div>
        <nav className="space-y-0.5 p-3">
          {nav.map((item) => {
            const active = item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white', active && 'bg-brand text-white hover:bg-brand')}>
                <item.icon size={17} />{t(item.key)}
              </Link>
            );
          })}
        </nav>
        <div className="mx-3 mt-4 border-t border-white/10 pt-3">
          <Link href="/superadmin" className="flex items-center gap-2 rounded px-3 py-2 text-xs text-white/50 hover:bg-white/10"><BarChart3 size={14} /> {t('shell.platform')}</Link>
        </div>
        <div className="sticky bottom-0 mt-8 border-t border-white/10 bg-[#1b1712] p-3">
          <div className="flex items-center gap-2 rounded p-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-xs font-bold">{(user.name ?? 'U')[0]}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{user.name}</p><p className="truncate text-[10px] text-white/50">{roleLabel}</p></div>
            <button onClick={signOut} title={t('shell.logout')} aria-label={t('shell.logout')} className="rounded p-1.5 hover:bg-white/10"><LogOut size={15} /></button>
          </div>
        </div>
      </aside>
      {open ? <button className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setOpen(false)} aria-label={t('shell.close')} /> : null}
      <div className="md:pl-64">
        <div className="hidden h-14 items-center justify-between border-b border-line bg-white px-6 md:flex">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-semibold">{t('shell.newsroom')}</span>
            <span className="text-muted">/</span>
            <span className="text-muted">{current ? t(current.key) : t('nav.dashboard')}</span>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Link href="/" target="_blank" className="text-xs font-semibold text-muted hover:text-brand">{t('shell.viewSite')}</Link>
            <span className="rounded-full bg-green-50 px-2 py-1 text-[10px] font-bold text-green-700">{t('shell.live')}</span>
          </div>
        </div>
        <main className="p-4 md:p-6" data-dashboard-language={language} data-count-sample={n(1234)}>{children}</main>
      </div>
    </div>
  );
}
