import Link from 'next/link';
import { Bookmark, BookOpen, Menu, Radio, Search, User } from 'lucide-react';
import type { TenantPublicConfig } from '@/lib/types';
import { DesktopLangSwitch } from './desktop-lang-switch';
import { DesktopNav } from './desktop-nav';
import { Logo } from './logo';

export function Header({ config }: { config: TenantPublicConfig }) {
  const nav = config.menus.find((m) => m.location === 'header')?.items?.filter((i) => i.isActive !== false).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)) ?? [];
  const today = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <header className="m-header ed-head" data-mobile-header>
      <div className="border-b border-line bg-paper/95 backdrop-blur md:hidden">
        <div className="masthead-rule" />
        <div className="container-shell flex items-center justify-between gap-4 py-4">
          <div className="m-header-logo flex items-center gap-3">
            <details className="relative">
              <summary className="list-none rounded-md border border-line p-2" aria-label="మెనూ తెరవండి"><Menu size={20} /></summary>
              <nav className="absolute z-50 mt-2 w-64 rounded-lg border border-line bg-white p-2 shadow-xl">
                {nav.map((item) => <Link key={item.url} href={item.url} className="block rounded px-3 py-2 text-sm font-medium hover:bg-neutral-50">{item.labelTe}</Link>)}
              </nav>
            </details>
            <Logo branding={config.tenant.branding} settings={config.tenant.settings} />
          </div>
          <div className="flex items-center gap-2">
            <Link href="/search" className="rounded-full border border-line p-2.5 hover:bg-white" aria-label="వెతకండి"><Search size={18} /></Link>
            <Link href="/epaper" className="hidden items-center gap-1.5 rounded-full border border-line px-3 py-2 text-sm font-medium hover:bg-white sm:flex"><BookOpen size={16} /> ఈ-పేపర్</Link>
            <Link href="/spot-news" className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-white" style={{ background: 'var(--brand)' }}><Radio size={16} /> స్పాట్</Link>
          </div>
        </div>
      </div>
      <div className="hidden md:block">
        <div className="editorial-shell flex items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-6">
            <Logo branding={config.tenant.branding} settings={config.tenant.settings} slash />
            <p className="ed-masthead-date">{today}</p>
          </div>
          <div className="flex items-center gap-2">
            <DesktopLangSwitch />
            <Link href="/bookmarks" className="ed-icon-btn" aria-label="Bookmarks"><Bookmark size={15} /><span>Bookmarks</span></Link>
            <Link href="/search" className="ed-icon-btn" aria-label="Search"><Search size={15} /><span>Search</span></Link>
            <Link href="/profile" className="ed-icon-btn" aria-label="Profile"><User size={16} /></Link>
          </div>
        </div>
        <nav className="ed-nav" aria-label="Primary">
          <div className="editorial-shell">
            <DesktopNav items={nav} />
          </div>
        </nav>
      </div>
    </header>
  );
}