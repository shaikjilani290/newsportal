import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getConfig, serverApi } from '@/lib/server-api';
import type { Paginated, ArticleSummary } from '@/lib/types';
import { ArticleGrid } from '@/components/listing';
import { Pagination } from '@/components/pagination';
import { SearchBox } from '@/components/search-box';

export const dynamic = 'force-dynamic';
interface Props { params: { slug: string }; searchParams: { page?: string } }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const config = await getConfig();
  const category = config?.categories.find((c) => c.slug === params.slug);
  return { title: category ? category.nameTe + ' వార్తలు' : 'విభాగం', description: category ? category.nameTe + ' తాజా వార్తలు' : '' };
}
export default async function CategoryPage({ params, searchParams }: Props) {
  const config = await getConfig();
  if (!config) notFound();
  const category = config.categories.find((c) => c.slug === params.slug);
  if (!category) notFound();
  const page = Math.max(1, Number(searchParams.page) || 1);
  const data = await serverApi<Paginated<ArticleSummary>>('/public/articles?category=' + encodeURIComponent(params.slug) + '&page=' + page + '&pageSize=12');
  return (
    <div className="container-shell py-8">
      <header className="mb-6 border-b-4 pb-4" style={{ borderColor: category.color }}>
        <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: category.color }}>విభాగం</p>
        <h1 className="mt-1 text-4xl font-black">{category.nameTe}</h1>
        <p className="mt-1 text-sm text-muted">{category.nameEn} · {data?.total ?? 0} వార్తలు</p>
      </header>
      <div className="mb-6 max-w-xl"><SearchBox /></div>
      {data ? <ArticleGrid data={data} /> : <p className="text-muted">లోడ్ చేయలేకపోయాం.</p>}
      {data ? <Pagination page={page} totalPages={data.totalPages} makeHref={(p) => '/category/' + params.slug + '?page=' + p} /> : null}
    </div>
  );
}
