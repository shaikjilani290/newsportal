import type { ArticleSummary, Paginated } from '@/lib/types';
import { ArticleCard } from './article-card';

export function ArticleGrid({ data }: { data: Paginated<ArticleSummary> }) {
  if (!data.items.length) return <div className="rounded-lg border border-dashed border-line bg-white py-16 text-center"><p className="text-lg font-bold">వార్తలు ఇంకా లేవు</p><p className="mt-1 text-sm text-muted">త్వరలో ఈ విభాగంలో కొత్త వార్తలు వస్తాయి.</p></div>;
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{data.items.map((a) => <ArticleCard key={a.id} article={a} />)}</div>;
}
