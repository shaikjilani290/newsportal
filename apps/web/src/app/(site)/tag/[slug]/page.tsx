import type { Metadata } from 'next';
import { serverApi } from '@/lib/server-api';
import type { Paginated, ArticleSummary } from '@/lib/types';
import { ArticleGrid } from '@/components/listing';
import { Pagination } from '@/components/pagination';

export const dynamic = 'force-dynamic';
interface Props { params: { slug: string }; searchParams: { page?: string } }
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: '#' + params.slug + ' వార్తలు' }; }
export default async function TagPage({ params, searchParams }: Props) {
  const page = Math.max(1, Number(searchParams.page) || 1);
  const data = await serverApi<Paginated<ArticleSummary>>('/public/articles?tag=' + encodeURIComponent(params.slug) + '&page=' + page + '&pageSize=12');
  return (
    <div className="container-shell py-8">
      <header className="mb-6 border-b-4 border-brand pb-4"><p className="text-xs font-bold uppercase tracking-widest text-brand">ట్యాగ్</p><h1 className="mt-1 text-4xl font-black">#{params.slug}</h1><p className="mt-1 text-sm text-muted">{data?.total ?? 0} వార్తలు</p></header>
      {data ? <ArticleGrid data={data} /> : null}
      {data ? <Pagination page={page} totalPages={data.totalPages} makeHref={(p) => '/tag/' + params.slug + '?page=' + p} /> : null}
    </div>
  );
}
