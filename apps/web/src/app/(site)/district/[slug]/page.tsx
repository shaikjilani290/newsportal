import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getConfig, serverApi } from '@/lib/server-api';
import type { Paginated, ArticleSummary } from '@/lib/types';
import { ArticleGrid } from '@/components/listing';
import { Pagination } from '@/components/pagination';

export const dynamic = 'force-dynamic';
interface Props { params: { slug: string }; searchParams: { page?: string } }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const config = await getConfig();
  const district = config?.districts.find((d) => d.slug === params.slug);
  return { title: district ? district.name + ' జిల్లా వార్తలు' : 'జిల్లా' };
}
export default async function DistrictPage({ params, searchParams }: Props) {
  const config = await getConfig();
  if (!config) notFound();
  const district = config.districts.find((d) => d.slug === params.slug);
  if (!district) notFound();
  const page = Math.max(1, Number(searchParams.page) || 1);
  const data = await serverApi<Paginated<ArticleSummary>>('/public/articles?district=' + encodeURIComponent(params.slug) + '&page=' + page + '&pageSize=12');
  return (
    <div className="container-shell py-8">
      <header className="mb-6 border-b-4 border-brand pb-4"><p className="text-xs font-bold uppercase tracking-widest text-brand">{district.state}</p><h1 className="mt-1 text-4xl font-black">{district.name} జిల్లా వార్తలు</h1><p className="mt-1 text-sm text-muted">{data?.total ?? 0} వార్తలు</p></header>
      {data ? <ArticleGrid data={data} /> : null}
      {data ? <Pagination page={page} totalPages={data.totalPages} makeHref={(p) => '/district/' + params.slug + '?page=' + p} /> : null}
    </div>
  );
}
