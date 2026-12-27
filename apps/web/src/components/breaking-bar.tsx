import Link from 'next/link';
import type { ArticleSummary } from '@/lib/types';
import { articleHref, timeAgo } from '@/lib/format';

export function BreakingBar({ items }: { items: ArticleSummary[] }) {
  if (!items.length) return null;
  const lead = items[0];
  return (
    <div className="ed-breaking" role="region" aria-label="Breaking news">
      <div className="editorial-shell flex items-center gap-3 py-2.5 md:gap-4 md:py-3">
        <span className="ed-breaking-dot" aria-hidden />
        <span className="ed-breaking-label hidden shrink-0 md:inline">Breaking</span>
        <Link href={articleHref(lead)} className="ed-breaking-headline line-clamp-2 min-w-0 flex-1 hover:text-brand">
          {lead.titleTe}
        </Link>
        {items.length > 1 ? (
          <div className="hidden shrink-0 items-center gap-4 lg:flex">
            {items.slice(1, 3).map((item) => (
              <Link key={item.id} href={articleHref(item)} className="ed-breaking-headline max-w-[260px] truncate text-[13px] hover:text-brand">{item.titleTe}</Link>
            ))}
          </div>
        ) : null}
        <span className="ed-breaking-time">{timeAgo(lead.publishedAt)}</span>
      </div>
    </div>
  );
}