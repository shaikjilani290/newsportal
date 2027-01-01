'use client';
import Link from 'next/link';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';
import type { ArticleSummary } from '@/lib/types';
import { articleHref, timeAgo } from '@/lib/format';

export function BreakingBar({ items }: { items: ArticleSummary[] }) {
  const { prefs } = useMobilePrefs();
  if (!items.length) return null;
  const en = prefs.language === 'en';
  const lead = items[0];
  const title = en && lead.titleEn?.trim() ? lead.titleEn : lead.titleTe;
  return (
    <div className="ed-breaking" role="region" aria-label={en ? 'Breaking news' : 'బ్రేకింగ్ వార్తలు'}>
      <div className="editorial-shell flex items-center gap-3 py-2.5">
        <span className="ed-breaking-dot" aria-hidden />
        <span className="ed-breaking-label shrink-0">LIVE</span>
        <Link href={articleHref(lead)} className="ed-breaking-headline line-clamp-2 min-w-0 flex-1 hover:text-brand">{title}</Link>
        <span className="ed-breaking-time">{timeAgo(lead.publishedAt, prefs.language)}</span>
      </div>
    </div>
  );
}