import type { Metadata } from 'next';
import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import type { ArticleSummary } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { Radio } from 'lucide-react';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'స్పాట్ న్యూస్' };

export default async function SpotNewsPage() {
  const items = await serverApi<ArticleSummary[]>('/public/spot-news') ?? [];
  return (
    <div className="container-shell max-w-4xl py-10">
      <header className="rounded-lg bg-[#1b1712] p-6 text-white">
        <div className="flex items-center gap-2 text-red-400"><Radio size={19} /><span className="text-xs font-black uppercase tracking-widest">లైవ్ అప్‌డేట్లు</span></div>
        <h1 className="mt-2 text-3xl font-black">స్పాట్ న్యూస్</h1>
        <p className="mt-1 text-sm text-white/60">క్షణికాంశాలు, వేగంగా నిజమైన సమాచారం.</p>
      </header>
      <div className="mt-6 space-y-3">
        {items.map((item) => (
          <article key={item.id} className="rounded-lg border border-line bg-white p-5">
            <div className="flex items-center justify-between gap-3"><span className="rounded bg-red-50 px-2 py-1 text-[10px] font-bold text-red-700">బ్రేకింగ్</span><span className="text-xs text-muted">{timeAgo(item.publishedAt)}</span></div>
            <h2 className="mt-2 text-xl font-bold">{item.titleTe}</h2>
            {item.summaryTe ? <p className="mt-1 text-sm leading-6 text-muted">{item.summaryTe}</p> : null}
            <Link href={'/telugu-news/' + (item.category?.slug ?? 'news') + '/' + item.slug + '-' + item.id} className="mt-2 inline-block text-xs font-bold text-brand">పూర్తిగా చదవండి →</Link>
          </article>
        ))}
        {!items.length ? <p className="rounded-lg border border-dashed border-line bg-white py-12 text-center text-muted">ప్రస్తుతం స్పాట్ న్యూస్ లేదు.</p> : null}
      </div>
    </div>
  );
}
