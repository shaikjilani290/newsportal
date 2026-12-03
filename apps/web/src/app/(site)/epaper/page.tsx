import type { Metadata } from 'next';
import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { BookOpen, Lock, ChevronRight } from 'lucide-react';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'ఈ-పేపర్' };
interface Edition { id: string; editionName: string; publishDate: string; isPremium: boolean; pageCount: number; status: string }

export default async function EpaperIndex() {
  const editions = await serverApi<Edition[]>('/public/epaper/editions') ?? [];
  return (
    <div className="container-shell py-10">
      <header className="mb-8 rounded-xl bg-[#1b1712] p-8 text-white">
        <div className="flex items-center gap-2 text-amber-300"><BookOpen size={20} /><span className="text-xs font-black uppercase tracking-widest">డిజిటల్ ఎడిషన్</span></div>
        <h1 className="mt-2 text-4xl font-black">ఈ-పేపర్</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-white/60">ప్రింట్ పేపర్‌ను అదే రూపంలో, పేజీల వారీగా జూమ్ చేసి చదవండి. మొబైల్‌లోనూ సులభం.</p>
      </header>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {editions.map((edition) => (
          <Link key={edition.id} href={'/epaper/' + edition.id} className="card-hover group overflow-hidden rounded-lg border border-line bg-white">
            <div className="relative flex h-56 items-center justify-center overflow-hidden bg-[#ece4d6]">
              <div className="h-44 w-32 rotate-[-3deg] rounded-sm border border-black/10 bg-white p-3 shadow-xl transition group-hover:rotate-0"><div className="h-2 w-3/4 bg-neutral-800" /><div className="mt-1 h-1 w-1/2 bg-red-700" /><div className="mt-3 h-16 bg-neutral-200" /><div className="mt-2 space-y-1"><div className="h-1 bg-neutral-300" /><div className="h-1 bg-neutral-300" /><div className="h-1 w-2/3 bg-neutral-300" /></div></div>
              {edition.isPremium ? <span className="absolute right-2 top-2 flex items-center gap-1 rounded bg-amber-400 px-2 py-1 text-[10px] font-bold text-black"><Lock size={10} /> ప్రీమియం</span> : null}
            </div>
            <div className="flex items-center justify-between p-4"><div><h2 className="font-black">{edition.editionName}</h2><p className="text-xs text-muted">{new Date(edition.publishDate).toLocaleDateString('te-IN', { day: 'numeric', month: 'long', year: 'numeric' })} · {edition.pageCount} పేజీలు</p></div><ChevronRight className="text-muted" /></div>
          </Link>
        ))}
        {!editions.length ? <div className="col-span-full rounded-lg border border-dashed border-line bg-white py-16 text-center"><p className="font-bold">ఈ-పేపర్ ఎడిషన్లు ఇంకా లేవు</p><p className="mt-1 text-sm text-muted">సంపాదకులు PDF అప్‌లోడ్ చేసిన తర్వాత ఇక్కడ కనిపిస్తాయి.</p></div> : null}
      </div>
    </div>
  );
}
