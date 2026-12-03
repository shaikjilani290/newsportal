import Link from 'next/link';
export function Pagination({ page, totalPages, makeHref }: { page: number; totalPages: number; makeHref: (page: number) => string }) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: Math.min(totalPages, 9) }, (_, i) => Math.max(1, Math.min(totalPages - 8, page - 4)) + i).filter((p) => p >= 1 && p <= totalPages);
  return (
    <nav className="mt-8 flex flex-wrap items-center justify-center gap-2" aria-label="పేజీలు">
      {page > 1 ? <Link href={makeHref(page - 1)} className="rounded border border-line bg-white px-3 py-1.5 text-sm">‹ మునుపటి</Link> : null}
      {pages.map((p) => <Link key={p} href={makeHref(p)} aria-current={p === page ? 'page' : undefined} className={'rounded border px-3 py-1.5 text-sm ' + (p === page ? 'border-brand bg-brand text-white' : 'border-line bg-white hover:border-brand')}>{p}</Link>)}
      {page < totalPages ? <Link href={makeHref(page + 1)} className="rounded border border-line bg-white px-3 py-1.5 text-sm">తరువాత ›</Link> : null}
    </nav>
  );
}
