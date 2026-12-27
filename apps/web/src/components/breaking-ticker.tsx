import Link from 'next/link';
import type { ArticleSummary } from '@/lib/types';
import { articleHref } from '@/lib/format';
import { LangText } from '@/components/lang-text';

function clockTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function BreakingTicker({ items }: { items: ArticleSummary[] }) {
  if (!items.length) return null;
  const lead = items[0];
  return (
    <div className="ed-breaking">
      <div className="editorial-shell flex items-center gap-3 py-2.5">
        <span className="ed-breaking-dot" aria-hidden="true" />
        <span className="ed-breaking-label shrink-0">Breaking News</span>
        <Link href={articleHref(lead)} className="ed-breaking-headline min-w-0 flex-1 truncate hover:text-brand">
          <LangText te={lead.titleTe} en={lead.titleEn} />
        </Link>
        <span className="ed-breaking-time shrink-0">{clockTime(lead.publishedAt)}</span>
      </div>
    </div>
  );
}
