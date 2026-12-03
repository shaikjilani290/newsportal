import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { serverApi } from '@/lib/server-api';

export const dynamic = 'force-dynamic';
interface Props { params: { slug: string } }
interface PageData { titleTe: string; titleEn: string; bodyTe: string; updatedAt: string }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await serverApi<PageData>('/public/pages/' + params.slug);
  return { title: page?.titleTe ?? 'పేజీ' };
}
export default async function StaticPage({ params }: Props) {
  const page = await serverApi<PageData>('/public/pages/' + params.slug);
  if (!page) notFound();
  return (
    <div className="container-shell max-w-3xl py-12">
      <h1 className="text-4xl font-black">{page.titleTe}</h1>
      <p className="mt-1 text-xs uppercase tracking-widest text-muted">{page.titleEn}</p>
      <div className="prose-news mt-6" dangerouslySetInnerHTML={{ __html: page.bodyTe }} />
    </div>
  );
}
