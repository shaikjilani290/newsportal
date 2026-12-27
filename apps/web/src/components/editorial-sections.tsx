import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import type { ArticleSummary } from '@/lib/types';
import { articleHref } from '@/lib/format';
import { StoryImage, imageOf } from '@/components/story-image';
import { LangText, TimeAgo } from '@/components/lang-text';

/** Thin-ruled section header: title row (with optional coral dash / extra
 *  controls) on the left, optional "View all" action on the right. */
export function EditorialSectionHeader({
  title,
  href,
  action = 'View all',
  dash = true,
  children,
  right,
}: {
  title: string;
  href?: string;
  action?: string;
  dash?: boolean;
  children?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <header className="es-head">
      <div className="es-head-main">
        <div className="es-head-titlerow">
          <h2 className="es-head-title">{title}</h2>
          {children}
        </div>
        {dash ? <span className="es-dash" aria-hidden="true" /> : null}
      </div>
      {right ?? (href ? (
        <Link href={href} className="es-more">
          {action}
          <ArrowRight size={14} />
        </Link>
      ) : null)}
    </header>
  );
}

/** Story card with two editorial shapes: a full image-led card and a compact
 *  horizontal thumbnail story used inside stacked columns. */
export function EditorialStoryCard({ article, variant = 'lead' }: { article: ArticleSummary; variant?: 'lead' | 'compact' }) {
  if (variant === 'compact') {
    return (
      <article className="es-mini">
        <Link href={articleHref(article)} className="es-mini-link group">
          <div className="es-mini-media">
            <StoryImage article={article} className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0">
            <h3 className="es-mini-title line-clamp-2"><LangText te={article.titleTe} en={article.titleEn} /></h3>
            {article.summaryTe || article.summaryEn ? <p className="es-mini-desc line-clamp-1"><LangText te={article.summaryTe ?? ''} en={article.summaryEn} /></p> : null}
            <p className="es-time mt-1.5"><TimeAgo value={article.publishedAt} /></p>
          </div>
        </Link>
      </article>
    );
  }
  return (
    <article className="es-card">
      <Link href={articleHref(article)} className="es-card-link group block">
        <div className="es-card-media">
          <StoryImage article={article} className="h-full w-full object-cover" />
        </div>
        <h3 className="es-card-title mt-3 line-clamp-3"><LangText te={article.titleTe} en={article.titleEn} /></h3>
        {article.summaryTe || article.summaryEn ? <p className="es-card-desc mt-2 line-clamp-2"><LangText te={article.summaryTe ?? ''} en={article.summaryEn} /></p> : null}
        <p className="es-time mt-2">
          {article.district?.name ? `${article.district.name} · ` : ''}
          <TimeAgo value={article.publishedAt} />
        </p>
      </Link>
    </article>
  );
}

/** Compact horizontal feed row: thumbnail left, category + headline,
 *  short description, publish time, thin editorial separator. */
export function CompactNewsRow({ article }: { article: ArticleSummary }) {
  const hasImage = Boolean(imageOf(article));
  return (
    <article className={hasImage ? 'es-row' : 'es-row no-media'}>
      <Link href={articleHref(article)} className="es-row-link group">
        {hasImage ? (
          <div className="es-row-media">
            <StoryImage article={article} className="h-full w-full object-cover" />
          </div>
        ) : null}
        <div className="min-w-0">
          <span className="es-row-cat">{article.category?.nameEn ?? article.category?.nameTe ?? 'News'}</span>
          <h3 className="es-row-title line-clamp-2"><LangText te={article.titleTe} en={article.titleEn} /></h3>
          {article.summaryTe || article.summaryEn ? <p className="es-row-desc line-clamp-2"><LangText te={article.summaryTe ?? ''} en={article.summaryEn} /></p> : null}
          <p className="es-row-time"><TimeAgo value={article.publishedAt} /></p>
        </div>
      </Link>
    </article>
  );
}

/** One half of a paired category section: large serif heading, one featured
 *  landscape photo, then two or three supporting headlines on thin
 *  separators. Renders only what the category actually has. */
export function CategorySplitSection({
  title,
  href,
  articles,
}: {
  title: string;
  href: string;
  articles: ArticleSummary[];
}) {
  if (!articles.length) return null;
  const [featured, ...rest] = articles;
  const supporting = rest.slice(0, 3);
  return (
    <section className="es-split">
      <div className="es-split-head">
        <h3 className="es-split-title">{title}</h3>
        <Link href={href} className="es-more">
          View all
          <ArrowRight size={14} />
        </Link>
      </div>
      <Link href={articleHref(featured)} className="es-split-feature group block">
        <div className="es-split-media">
          <StoryImage article={featured} className="h-full w-full object-cover" />
        </div>
        <h4 className="es-split-feature-title line-clamp-3"><LangText te={featured.titleTe} en={featured.titleEn} /></h4>
        {featured.summaryTe || featured.summaryEn ? <p className="es-card-desc mt-2 line-clamp-2"><LangText te={featured.summaryTe ?? ''} en={featured.summaryEn} /></p> : null}
      </Link>
      {supporting.length ? (
        <div className="es-split-list">
          {supporting.map((article) => (
            <article key={article.id} className="es-split-item">
              <Link href={articleHref(article)} className="group block">
                <h5 className="es-split-item-title line-clamp-2"><LangText te={article.titleTe} en={article.titleEn} /></h5>
                <p className="es-time mt-1.5"><TimeAgo value={article.publishedAt} /></p>
              </Link>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/** Latest news feed: header plus compact horizontal rows. */
export function LatestNewsFeed({ articles, href = '/search' }: { articles: ArticleSummary[]; href?: string }) {
  if (!articles.length) return null;
  return (
    <div className="es-feed">
      <EditorialSectionHeader title="Latest news" href={href} action="All news" dash={false} />
      <div className="es-feed-list">
        {articles.map((article) => (
          <CompactNewsRow key={article.id} article={article} />
        ))}
      </div>
    </div>
  );
}

/** Around You: location line with pin. */
export function AroundLocation({ children }: { children: React.ReactNode }) {
  return (
    <span className="es-loc">
      <MapPin size={14} aria-hidden="true" />
      {children}
    </span>
  );
}
