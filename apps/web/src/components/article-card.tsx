import Link from 'next/link';
import type { ArticleSummary } from '@/lib/types';
import { articleHref, compactNumber, timeAgo } from '@/lib/format';
import { Flame, Lock } from 'lucide-react';

export function CategoryPill({ article }: { article: ArticleSummary }) {
  if (!article.category) return null;
  return <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: article.category.color }}>{article.category.nameTe}</span>;
}

export function ArticleCard({ article, size = 'md', showSummary = true }: { article: ArticleSummary; size?: 'sm' | 'md' | 'lg'; showSummary?: boolean }) {
  const href = articleHref(article);
  const image = article.image?.url ?? article.imageUrl;
  if (size === 'sm') {
    return (
      <Link href={href} className="group flex gap-3 border-b border-line pb-3">
        {image ? <img src={image} alt={article.image?.alt ?? article.titleTe} className="h-20 w-24 shrink-0 rounded object-cover" loading="lazy" /> : <div className="grid h-20 w-24 shrink-0 place-items-center rounded bg-line/60 text-xs text-muted">వార్త</div>}
        <div className="min-w-0">
          <CategoryPill article={article} />
          <h3 className="mt-1 line-clamp-3 text-sm font-bold leading-6 headline-link">{article.titleTe}</h3>
          <p className="mt-1 text-[11px] text-muted">{timeAgo(article.publishedAt)}</p>
        </div>
      </Link>
    );
  }
  return (
    <article className="card-hover group overflow-hidden rounded-lg border border-line bg-white">
      <Link href={href} className="block">
        <div className={'relative overflow-hidden bg-neutral-100 ' + (size === 'lg' ? 'aspect-[16/9]' : 'aspect-[16/10]')}>
          {image ? <img src={image} alt={article.image?.alt ?? article.imageCaption ?? article.titleTe} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" loading="lazy" /> : <div className="grid h-full place-items-center text-sm text-muted">చిత్రం అందుబాటులో లేదు</div>}
          {article.isBreaking ? <span className="absolute left-2 top-2 flex items-center gap-1 rounded bg-red-700 px-2 py-1 text-[10px] font-bold text-white"><Flame size={12} /> బ్రేకింగ్</span> : null}
          {article.isPremium ? <span className="absolute right-2 top-2 flex items-center gap-1 rounded bg-amber-400 px-2 py-1 text-[10px] font-bold text-black"><Lock size={11} /> ప్రీమియం</span> : null}
        </div>
      </Link>
      <div className="p-4">
        <div className="flex items-center gap-2"><CategoryPill article={article} />{article.district ? <span className="text-[11px] text-muted">· {article.district.name}</span> : null}</div>
        <Link href={href}><h3 className={'mt-1.5 font-bold leading-snug headline-link ' + (size === 'lg' ? 'text-2xl md:text-3xl' : 'text-lg')}>{article.titleTe}</h3></Link>
        {showSummary && article.summaryTe ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">{article.summaryTe}</p> : null}
        <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
          <span>{timeAgo(article.publishedAt)} · {article.readingMinutes} నిమి పఠనం</span>
          <span>{compactNumber(article.views)} చదివారు</span>
        </div>
      </div>
    </article>
  );
}

export function HeroStory({ article }: { article: ArticleSummary }) {
  const href = articleHref(article);
  const image = article.image?.url ?? article.imageUrl;
  return (
    <article className="group relative overflow-hidden rounded-lg bg-neutral-900 text-white shadow-card">
      <Link href={href}>
        {image ? <img src={image} alt={article.image?.alt ?? article.titleTe} className="h-[360px] w-full object-cover opacity-90 transition duration-700 group-hover:scale-[1.02] md:h-[480px]" fetchPriority="high" /> : <div className="h-[360px] bg-neutral-800 md:h-[480px]" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-transparent" />
        <div className="absolute bottom-0 p-5 md:p-8">
          <div className="mb-2 flex items-center gap-2">
            {article.isBreaking ? <span className="rounded bg-red-600 px-2 py-1 text-[10px] font-bold">బ్రేకింగ్</span> : null}
            <span className="text-xs font-bold uppercase tracking-widest text-amber-300">{article.category?.nameTe}</span>
          </div>
          <h2 className="max-w-3xl text-2xl font-black leading-tight md:text-4xl">{article.titleTe}</h2>
          {article.summaryTe ? <p className="mt-3 hidden max-w-2xl text-sm leading-7 text-white/80 md:line-clamp-2 md:block">{article.summaryTe}</p> : null}
          <p className="mt-3 text-xs text-white/60">{timeAgo(article.publishedAt)} · {article.readingMinutes} నిమి పఠనం</p>
        </div>
      </Link>
    </article>
  );
}
