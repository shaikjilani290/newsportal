import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
export function SectionHeading({ title, titleEn, href, color }: { title: string; titleEn?: string; href?: string; color?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between border-b-2 border-ink pb-2">
      <div className="flex items-baseline gap-2">
        <span className="h-4 w-1.5 rounded-sm" style={{ background: color ?? 'var(--brand)' }} />
        <h2 className="text-xl font-black md:text-2xl">{title}</h2>
        {titleEn ? <span className="hidden text-[11px] uppercase tracking-widest text-muted md:inline">{titleEn}</span> : null}
      </div>
      {href ? <Link href={href} className="flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand">అన్నీ <ArrowRight size={14} /></Link> : null}
    </div>
  );
}
