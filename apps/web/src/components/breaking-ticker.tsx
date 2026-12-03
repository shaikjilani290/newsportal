import Link from 'next/link';
import type { ArticleSummary } from '@/lib/types';
import { articleHref } from '@/lib/format';
import { Zap } from 'lucide-react';

export function BreakingTicker({ items }: { items: ArticleSummary[] }) {
  if (!items.length) return null;
  const list = [...items, ...items];
  return (
    <div className="border-b border-line bg-[#1b1712] text-white">
      <div className="container-shell flex items-center gap-3 py-2.5">
        <span className="flex shrink-0 items-center gap-1 rounded bg-red-600 px-2 py-1 text-[11px] font-black uppercase tracking-wider"><Zap size={12} /> బ్రేకింగ్</span>
        <div className="relative flex-1 overflow-hidden">
          <div className="ticker-track">
            {list.map((a, i) => <Link key={a.id + i} href={articleHref(a)} className="mr-10 text-sm hover:text-amber-300">{a.titleTe}</Link>)}
          </div>
        </div>
      </div>
    </div>
  );
}
