import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { serverApi } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

interface SharedClip {
  shareToken: string;
  url: string;
  width: number;
  height: number;
  edition: { id: string; name: string; publishDate: string; pageNumber: number };
}

export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  const clip = await serverApi<SharedClip>('/public/epaper/clips/' + params.token);
  if (!clip) return { title: 'క్లిప్పింగ్ కనబడలేదు' };
  return {
    title: clip.edition.name + ' · ' + clip.edition.publishDate + ' · పేజీ ' + clip.edition.pageNumber,
    description: 'ఈ-పేపర్ క్లిప్పింగ్',
    openGraph: { title: clip.edition.name, description: clip.edition.publishDate, images: [{ url: clip.url, width: clip.width, height: clip.height }] },
  };
}

export default async function SharedClipPage({ params }: { params: { token: string } }) {
  const clip = await serverApi<SharedClip>('/public/epaper/clips/' + params.token);
  if (!clip) notFound();
  return (
    <main className="container-shell max-w-3xl py-8">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">ఈ-పేపర్ క్లిప్పింగ్</p>
      <h1 className="mt-1 text-xl font-black">{clip.edition.name}</h1>
      <p className="text-sm text-muted">{new Date(clip.edition.publishDate).toLocaleDateString('te-IN', { day: 'numeric', month: 'long', year: 'numeric' })} · పేజీ {clip.edition.pageNumber}</p>
      <div className="mt-4 overflow-hidden rounded-lg border border-line bg-white"><img src={clip.url} alt="E-paper clipping" width={clip.width} height={clip.height} className="h-auto w-full" /></div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={clip.url} download={'clip-' + clip.shareToken + '.webp'} className="rounded bg-brand px-4 py-2 text-sm font-bold text-white">చిత్రాన్ని డౌన్‌లోడ్ చేయండి</a>
        <Link href={'/epaper/' + clip.edition.id} className="rounded border border-line px-4 py-2 text-sm font-semibold">పూర్తి ఈ-పేపర్ చదవండి</Link>
      </div>
    </main>
  );
}
