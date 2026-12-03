import type { Metadata } from 'next';
import { serverApi } from '@/lib/server-api';
import type { Paginated, ArticleSummary } from '@/lib/types';
import { ArticleGrid } from '@/components/listing';
import { SearchBox } from '@/components/search-box';
import { Pagination } from '@/components/pagination';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'వెతకండి' };
export default async function SearchPage({ searchParams }: { searchParams: { q?: string; page?: string } }) {
  const q = (searchParams.q ?? '').trim();
  const page = Math.max(1, Number(searchParams.page) || 1);
  const data = q ? await serverApi<Paginated<ArticleSummary>>('/public/search?q=' + encodeURIComponent(q) + '&page=' + page + '&pageSize=12') : null;
  return (
    <div className="container-shell py-10">
      <h1 className="text-3xl font-black">వార్తల్లో వెతకండి</h1>
      <div className="mt-5 max-w-2xl"><SearchBox initial={q} autoFocus /></div>
      {q ? <p className="mt-5 text-sm text-muted">“{q}” కోసం {data?.total ?? 0} ఫలితాలు</p> : <p className="mt-5 text-sm text-muted">పదం లేదా జిల్లా పేరు టైప్ చేయండి.</p>}
      <div className="mt-6">{data ? <ArticleGrid data={data} /> : null}</div>
      {data ? <Pagination page={page} totalPages={data.totalPages} makeHref={(p) => '/search?q=' + encodeURIComponent(q) + '&page=' + p} /> : null}
    </div>
  );
}
