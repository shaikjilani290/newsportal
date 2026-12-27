import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock, Radio } from 'lucide-react';
import { serverApi } from '@/lib/server-api';
import type { SpotNewsItem } from '@/lib/types';
import { timeAgo } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'స్పాట్ న్యూస్' };

export default async function SpotNewsPage() {
  const payload = await serverApi<{ items: SpotNewsItem[] }>('/public/spot-news');
  const items = payload?.items ?? [];
  const [lead, ...rest] = items;
  return (
    <div className="container-shell max-w-4xl py-6 md:py-10" data-spot-news>
      <header className="overflow-hidden rounded-2xl bg-[#1b1712] p-6 text-white md:rounded-lg md:p-8">
        <div className="flex items-center gap-2 text-red-400"><Radio size={19} /><span className="text-xs font-black uppercase tracking-widest">లైవ్ అప్‌డేట్లు</span></div>
        <h1 className="mt-2 text-3xl font-black md:text-4xl">స్పాట్ న్యూస్</h1>
        <p className="mt-1 text-sm text-white/60">క్షణికాంశాలు, వేగంగా నిజమైన సమాచారం.</p>
        {items.length ? <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold"><Clock size={12} /> {items.length} అప్‌డేట్లు · తాజావి పైన</p> : null}
      </header>

      {lead ? (
        <article className="mt-5 overflow-hidden rounded-2xl border border-line bg-white md:rounded-lg" data-spot-item>
          {lead.image?.url ?? lead.imageUrl ? (
            <img src={(lead.image?.url ?? lead.imageUrl) as string} alt={lead.headlineTe} className="aspect-[16/9] w-full object-cover" fetchPriority="high" />
          ) : null}
          <div className="p-5 md:p-6">
            <div className="flex flex-wrap items-center gap-2">
              {lead.isBreaking ? <span className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">బ్రేకింగ్</span> : null}
              {lead.category ? <span className="text-[11px] font-black uppercase tracking-wider" style={{ color: lead.category.color }}>{lead.category.nameTe}</span> : null}
              {lead.district ? <span className="text-[11px] font-semibold text-muted">{lead.district.name}</span> : null}
              <span className="ml-auto text-xs text-muted">{timeAgo(lead.publishedAt)}</span>
            </div>
            <h2 className="mt-2 text-2xl font-black leading-tight md:text-3xl">{lead.headlineTe}</h2>
            {lead.summaryTe ? <p className="mt-2 text-[15px] leading-7 text-muted md:text-base">{lead.summaryTe}</p> : null}
            {lead.videoUrl ? <video src={lead.videoUrl} controls playsInline preload="metadata" className="mt-4 w-full rounded-lg bg-black" /> : null}
            {lead.credit ? <p className="mt-2 text-[11px] text-muted">ఫొటో: {lead.credit}</p> : null}
          </div>
        </article>
      ) : null}

      <div className="mt-4 space-y-3">
        {rest.map((item) => (
          <article key={item.id} className="rounded-2xl border border-line bg-white p-4 md:rounded-lg md:p-5" data-spot-item>
            <div className="flex gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {item.isBreaking ? <span className="rounded bg-red-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-red-700">బ్రేకింగ్</span> : <span className="rounded bg-[#f5efe3] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#6b6459]">అప్‌డేట్</span>}
                  {item.category ? <span className="text-[11px] font-black uppercase tracking-wider" style={{ color: item.category.color }}>{item.category.nameTe}</span> : null}
                  {item.district ? <span className="text-[11px] font-semibold text-muted">{item.district.name}</span> : null}
                  <span className="ml-auto whitespace-nowrap text-xs text-muted">{timeAgo(item.publishedAt)}</span>
                </div>
                <h2 className="mt-1.5 text-lg font-black leading-snug md:text-xl">{item.headlineTe}</h2>
                {item.summaryTe ? <p className="mt-1 line-clamp-4 text-sm leading-6 text-muted md:line-clamp-none">{item.summaryTe}</p> : null}
                {item.videoUrl ? <video src={item.videoUrl} controls playsInline preload="metadata" className="mt-3 w-full rounded-lg bg-black" /> : null}
                {item.credit ? <p className="mt-1.5 text-[11px] text-muted">ఫొటో: {item.credit}</p> : null}
              </div>
              {item.image?.url ?? item.imageUrl ? (
                <img src={(item.image?.url ?? item.imageUrl) as string} alt={item.headlineTe} loading="lazy" className="h-24 w-28 shrink-0 rounded-xl object-cover md:rounded-lg" />
              ) : null}
            </div>
          </article>
        ))}
        {!items.length ? (
          <div className="rounded-2xl border border-dashed border-line bg-white py-14 text-center">
            <Radio className="mx-auto text-red-500" size={30} />
            <p className="mt-2 font-bold">ప్రస్తుతం స్పాట్ న్యూస్ లేదు</p>
            <p className="mt-1 text-sm text-muted">క్షణికాంశాలు వచ్చినప్పుడు ఇక్కడ కనిపిస్తాయి. బ్రేకింగ్ అలర్ట్స్ కోసం <Link href="/profile" className="font-bold text-brand">ప్రొఫైల్‌లో</Link> నోటిఫికేషన్లు ఆన్ చేయండి.</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
