import Link from 'next/link';
import { Bookmark, Menu, Search, User } from 'lucide-react';
import type { TenantPublicConfig } from '@/lib/types';
import { DesktopLangSwitch } from './desktop-lang-switch';
import { DesktopNav } from './desktop-nav';
import { Logo } from './logo';

export function Header({ config }: { config: TenantPublicConfig }) {
  const nav = config.menus.find((m) => m.location === 'header')?.items?.filter((i) => i.isActive !== false).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)) ?? [];
  const today = new Date().toLocaleDateString('en-CA', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <header className="m-header ed-head" data-mobile-header>
      <div className="masthead-rule md:hidden" />
      <div className="editorial-shell flex items-center justify-between gap-4 border-ink py-4 md:border-b md:py-5">
        <div className="flex items-center gap-4 md:gap-6">
          <details className="relative md:hidden">
            <summary className="list-none rounded-md border border-line p-2" aria-label="మెనూ తెరవండి"><Menu size={20} /></summary>
            <nav className="absolute z-50 mt-2 w-64 rounded-lg border border-line bg-white p-2 shadow-xl">
              {nav.map((item) => <Link key={item.url} href={item.url} className="block rounded px-3 py-2 text-sm font-medium hover:bg-neutral-50">{item.labelTe}</Link>)}
            </nav>
          </details>
          <Logo branding={config.tenant.branding} settings={config.tenant.settings} />
          <p className="ed-masthead-date hidden md:block">{today}</p>
        </div>
        <div className="flex items-center gap-1 md:gap-2">
          <DesktopLangSwitch />
          <Link href="/bookmarks" className="ed-icon-btn" aria-label="Bookmarks"><Bookmark size={16} /><span className="hidden lg:inline">Bookmarks</span></Link>
          <Link href="/search" className="ed-icon-btn" aria-label="Search"><Search size={16} /><span className="hidden lg:inline">Search</span></Link>
          <Link href="/account" className="ed-icon-btn" aria-label="Profile"><User size={16} /><span className="hidden lg:inline">Profile</span></Link>
        </div>
      </div>
      <nav className="ed-nav hidden md:block" aria-label="Primary">
        <div className="editorial-shell flex items-center justify-between gap-6 overflow-x-auto">
          <DesktopNav items={nav} />
        </div>
      </nav>
    </header>
  );
}