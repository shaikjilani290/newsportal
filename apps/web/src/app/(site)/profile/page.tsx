import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getConfig } from '@/lib/server-api';
import { ProfileCenter } from '@/components/mobile/profile-center';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'ప్రొఫైల్ & సెట్టింగ్స్' };

export default async function ProfilePage() {
  const config = await getConfig();
  if (!config) notFound();
  return <ProfileCenter config={config} />;
}
