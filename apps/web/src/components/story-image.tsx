import type { ArticleSummary } from '@/lib/types';

export const imageOf = (article: ArticleSummary) => article.image?.url ?? article.imageUrl;

export function StoryImage({ article, className, eager = false }: { article: ArticleSummary; className?: string; eager?: boolean }) {
  const src = imageOf(article);
  if (!src) return null;
  return (
    <img
      src={src}
      alt={article.image?.alt ?? article.imageCaption ?? article.titleTe}
      className={className}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
    />
  );
}
