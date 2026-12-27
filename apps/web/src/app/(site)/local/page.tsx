import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getConfig } from '@/lib/server-api';
import { LocalFeed } from '@/components/mobile/local-feed';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'స్థానిక వార్తలు' };

export default async function LocalPage() {
  const config = await getConfig();
  if (!config) notFound();
  return <LocalFeed config={config} />;
}
