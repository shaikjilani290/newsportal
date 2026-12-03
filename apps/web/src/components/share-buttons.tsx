'use client';
import { Share2, Twitter, Facebook, Link2, MessageCircle } from 'lucide-react';
import { useState } from 'react';

export function ShareButtons({ title, url }: { title: string; url: string }) {
  const [copied, setCopied] = useState(false);
  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); }
  }
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <span className="flex items-center gap-1 text-xs font-semibold text-muted"><Share2 size={14} /> పంచుకోండి</span>
      <a aria-label="X" className="rounded-full border border-line p-2 hover:border-black" href={'https://twitter.com/intent/tweet?text=' + encodedTitle + '&url=' + encodedUrl} target="_blank" rel="noreferrer"><Twitter size={15} /></a>
      <a aria-label="Facebook" className="rounded-full border border-line p-2 hover:border-[#1877f2]" href={'https://www.facebook.com/sharer/sharer.php?u=' + encodedUrl} target="_blank" rel="noreferrer"><Facebook size={15} /></a>
      <a aria-label="WhatsApp" className="rounded-full border border-line p-2 hover:border-[#25d366]" href={'https://wa.me/?text=' + encodedTitle + '%20' + encodedUrl} target="_blank" rel="noreferrer"><MessageCircle size={15} /></a>
      <button onClick={copy} className="flex items-center gap-1 rounded-full border border-line px-2.5 py-1.5 text-xs hover:border-brand" aria-label="లింక్ కాపీ"><Link2 size={14} /> {copied ? 'కాపీ అయింది' : 'లింక్'}</button>
    </div>
  );
}
