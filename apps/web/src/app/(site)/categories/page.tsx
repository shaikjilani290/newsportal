import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getConfig } from '@/lib/server-api';
import { SectionFeed } from '@/components/mobile/section-feed';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'విభాగాలు' };

export default async function CategoriesPage() {
  const config = await getConfig();
  if (!config) notFound();
  return <SectionFeed config={config} />;
}
