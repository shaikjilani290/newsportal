'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
export function SearchBox({ initial = '', autoFocus = false }: { initial?: string; autoFocus?: boolean }) {
  const [q, setQ] = useState(initial);
  const router = useRouter();
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push('/search?q=' + encodeURIComponent(q.trim())); }} className="flex items-center gap-2 rounded-lg border border-line bg-white p-10">
      <Search size={20} className="text-muted" />
      <input autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} placeholder="వార్తలు, ట్యాగ్‌లు, జిల్లాలు వెతకండి..." className="w-full bg-transparent py-2 text-base outline-none" aria-label="వార్తలు వెతకండి" />
      <button className="rounded-md bg-brand px-4 py-2 text-sm font-bold text-white">వెతకండి</button>
    </form>
  );
}
