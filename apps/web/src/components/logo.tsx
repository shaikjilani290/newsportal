import Link from 'next/link';
import type { Branding, SiteSettings } from '@/lib/types';

export function Logo({ branding, settings, compact = false, slash = false }: { branding: Branding; settings: SiteSettings; compact?: boolean; slash?: boolean }) {
  const name = branding.logoText || settings.siteNameTe || 'వార్త';
  const tagline = branding.taglineTe || settings.aboutTe || '';
  return (
    <Link href="/" className="inline-flex flex-col items-start leading-none focus-ring" aria-label={name}>
      <span className={(compact ? 'text-2xl font-black tracking-tight' : 'logo-title text-4xl md:text-5xl font-black tracking-tight')} style={{ fontFamily: '"Noto Serif Telugu", Georgia, serif', color: slash ? 'var(--ink)' : 'var(--brand)' }}>
        {name}{slash ? <span style={{ color: 'var(--brand)' }}>/</span> : null}
      </span>
      {!compact && tagline ? <span className="logo-tagline mt-2 text-[11px] md:text-xs uppercase tracking-[0.18em] text-muted">{tagline}</span> : null}
    </Link>
  );
}
