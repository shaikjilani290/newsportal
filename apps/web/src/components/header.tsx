import Link from 'next/link';
import { Search, Menu, BookOpen, Radio } from 'lucide-react';
import type { TenantPublicConfig } from '@/lib/types';
import { Logo } from './logo';

export function Header({ config }: { config: TenantPublicConfig }) {
  const nav = config.menus.find((m) => m.location === 'header')?.items?.filter((i) => i.isActive !== false).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)) ?? [];
  const today = new Date().toLocaleDateString('te-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <header className="border-b border-line bg-paper/95 backdrop-blur">
      <div className="masthead-rule" />
      <div className="container-shell flex items-center justify-between gap-4 py-4">
        <div className="flex items-center gap-3">
          <details className="relative md:hidden">
            <summary className="list-none rounded-md border border-line p-2" aria-label="మెనూ తెరవండి"><Menu size={20} /></summary>
            <nav className="absolute z-50 mt-2 w-64 rounded-lg border border-line bg-white p-2 shadow-xl">
              {nav.map((item) => <Link key={item.url} href={item.url} className="block rounded px-3 py-2 text-sm font-medium hover:bg-neutral-50">{item.labelTe}</Link>)}
            </nav>
          </details>
          <Logo branding={config.tenant.branding} settings={config.tenant.settings} />
        </div>
        <div className="hidden text-end md:block">
          <p className="text-xs text-muted">{today}</p>
          <p className="mt-1 text-xs font-medium" style={{ color: 'var(--brand)' }}>{config.tenant.settings.siteNameEn ?? 'Telugu Daily'}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/search" className="rounded-full border border-line p-2.5 hover:bg-white" aria-label="వెతకండి"><Search size={18} /></Link>
          <Link href="/epaper" className="hidden items-center gap-1.5 rounded-full border border-line px-3 py-2 text-sm font-medium hover:bg-white sm:flex"><BookOpen size={16} /> ఈ-పేపర్</Link>
          <Link href="/spot-news" className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-white" style={{ background: 'var(--brand)' }}><Radio size={16} /> స్పాట్</Link>
        </div>
      </div>
      <nav className="hidden border-t border-line md:block">
        <div className="container-shell flex items-center gap-1 overflow-x-auto">
          {nav.map((item) => (
            <Link key={item.url} href={item.url} className="whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-[13px] font-semibold hover:border-current hover:text-brand" style={{ color: 'var(--ink)' }}>
              {item.labelTe}
            </Link>
          ))}
          <Link href="/pages/about" className="whitespace-nowrap px-3 py-2.5 text-[13px] text-muted hover:text-brand">మా గురించి</Link>
        </div>
      </nav>
    </header>
  );
}
