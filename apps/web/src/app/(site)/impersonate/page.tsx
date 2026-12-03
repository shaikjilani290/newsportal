import type { Metadata } from 'next';
import { ImpersonateClient } from '@/components/impersonate-client';
export const metadata: Metadata = { title: 'ఖాతా ప్రవేశం', robots: { index: false } };
export default function ImpersonatePage({ searchParams }: { searchParams: { token?: string } }) {
  return <ImpersonateClient token={searchParams.token ?? ''} />;
}
