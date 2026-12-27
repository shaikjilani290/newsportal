import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { serverApi } from '@/lib/server-api';
import type { ArticleDetail } from '@/lib/types';
import { ArticleCard } from '@/components/article-card';
import { ShareButtons } from '@/components/share-buttons';
import { Comments } from '@/components/comments';
import { ArticleView } from '@/components/article-view';
import { ViewTracker } from '@/components/view-tracker';
import { NewsletterBox } from '@/components/newsletter';
import { ArticleMobileTools } from '@/components/article-mobile-tools';
import { articleHref, dateLabel, compactNumber, stripHtml } from '@/lib/format';

export const dynamic = 'force-dynamic';
interface Props { params: { category: string; slug: string } }
function articleId(slug: string): string | null {
  const match = slug.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  return match ? match[1] : null;
}
function widthOf(key: string): number {
  const match = key.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}
function widthEntries(variants?: Record<string, string>): string | undefined {
  const entries = Object.entries(variants ?? {}).filter(([key, value]) => Boolean(value) && widthOf(key) > 0).sort(([a], [b]) => widthOf(a) - widthOf(b));
  return entries.length ? entries.map(([key, value]) => value + ' ' + widthOf(key) + 'w').join(', ') : undefined;
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = articleId(params.slug);
  if (!id) return {};
  const article = await serverApi<ArticleDetail>('/public/articles/' + id);
  if (!article) return {};
  return {
    title: article.seo.title, description: article.seo.description,
    openGraph: { title: article.titleTe, description: article.seo.description, type: 'article', publishedTime: article.publishedAt, images: article.image?.url ? [article.image.url] : [] },
    alternates: { canonical: article.canonical },
  };
}
export default async function ArticlePage({ params }: Props) {
  const id = articleId(params.slug);
  if (!id) notFound();
  const article = await serverApi<ArticleDetail>('/public/articles/' + id);
  if (!article) notFound();
  const mobileImage = article.mobileImage ?? null;
  const heroImage = mobileImage ?? article.image;
  const toolsSummary = stripHtml(article.shortSummaryTe || article.summaryTe || article.bodyTe).slice(0, 600);
    return (
    <article className="container-shell py-6 md:py-9">
      <ViewTracker articleId={article.id} />
<ArticleView id={article.id} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(article.jsonLd) }} />
      <nav className="mb-4 flex flex-wrap items-center gap-1 text-xs text-muted" aria-label="బ్రెడ్‌క్రమ్">
        <Link href="/" className="hover:text-brand">హోమ్</Link><span>/</span>
        {article.category ? <><Link href={'/category/' + article.category.slug} className="hover:text-brand">{article.category.nameTe}</Link><span>/</span></> : null}
        <span className="line-clamp-1">{article.titleTe}</span>
      </nav>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <header>
            <div className="flex items-center gap-2">{article.category ? <Link href={'/category/' + article.category.slug} className="text-xs font-black uppercase tracking-widest" style={{ color: article.category.color }}>{article.category.nameTe}</Link> : null}{article.isBreaking ? <span className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">బ్రేకింగ్</span> : null}</div>
            <h1 className="mt-2 text-3xl font-black leading-tight md:text-5xl">{article.titleTe}</h1>
            {article.titleEn ? <p className="mt-2 text-base text-muted">{article.titleEn}</p> : null}
            {article.summaryTe ? <p className="mt-4 border-l-4 border-brand pl-4 text-lg leading-8 text-[#4c453c]">{article.summaryTe}</p> : null}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-line py-3 text-xs text-muted">
              <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">{(article.author?.name ?? 'వా')[0]}</span><span>{article.author?.name ?? 'న్యూస్‌రూమ్'}</span><span>·</span><time dateTime={article.publishedAt}>{dateLabel(article.publishedAt)}</time><span>·</span><span>{article.readingMinutes} నిమి</span></div>
              <span>{compactNumber(article.views)} పాఠకులు</span>
            </div>
          </header>
          <ArticleMobileTools
            id={article.id} articleSlug={article.slug} titleTe={article.titleTe} titleEn={article.titleEn}
            url={article.canonical} summary={toolsSummary} categorySlug={article.category?.slug ?? null}
            publishedAt={article.publishedAt} imageUrl={mobileImage?.url ?? article.image?.url ?? article.imageUrl}
          />
          {heroImage ? (
            <figure className="mt-5">
              <picture>
                {mobileImage?.url && mobileImage.variants && Object.keys(mobileImage.variants).length ? (
                  <source media="(max-width: 767px)" srcSet={Object.entries(mobileImage.variants).sort(([a], [b]) => widthOf(a) - widthOf(b)).map(([key, value]) => value + ' ' + widthOf(key) + 'w').join(', ')} sizes="100vw" />
                ) : mobileImage?.url ? <source media="(max-width: 767px)" srcSet={mobileImage.url} /> : null}
                <img src={heroImage.url} srcSet={widthEntries(heroImage.variants)} sizes="(max-width: 767px) 100vw, 900px" alt={heroImage.alt ?? article.titleTe} className="w-full rounded-lg object-cover" fetchPriority="high" />
              </picture>
              {(article.imageCaption || article.imageCredit) ? <figcaption className="mt-1.5 text-[11px] text-muted">{article.imageCaption}{article.imageCredit ? ' · ఫొటో: ' + article.imageCredit : ''}</figcaption> : null}
            </figure>
          ) : null}
          <div className="mt-5 flex items-center justify-between border-b border-line pb-3"><ShareButtons title={article.titleTe} url={article.canonical} /><span className="text-xs text-muted">{article.tags.length ? '# ' + article.tags.map((t) => t.name).join(' · ') : ''}</span></div>
          <div className="prose-news mt-6" dangerouslySetInnerHTML={{ __html: article.bodyTe }} />
          {article.tags.length ? <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">{article.tags.map((tag) => <Link key={tag.slug} href={'/tag/' + tag.slug} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-medium hover:border-brand hover:text-brand">#{tag.name}</Link>)}</div> : null}
          <div className="mt-5 print:hidden"><ShareButtons title={article.titleTe} url={article.canonical} /></div>
          <Comments articleId={article.id} initial={article.comments} enabled={article.allowComments} />
          {article.related.length ? (
            <section className="mt-10 border-t border-line pt-6"><h2 className="text-xl font-black">సంబంధిత వార్తలు</h2><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{article.related.slice(0, 3).map((a) => <ArticleCard key={a.id} article={a} showSummary={false} />)}</div></section>
          ) : null}
        </div>
        <aside className="space-y-5 lg:sticky lg:top-4 lg:self-start">
          <NewsletterBox />
          <div className="rounded-lg border border-line bg-white p-4"><h3 className="border-b border-line pb-2 text-sm font-black uppercase tracking-wider text-brand">తరువాత చదవండి</h3><div className="mt-2 divide-y divide-line">{article.readNext.slice(0, 5).map((a) => <Link key={a.id} href={articleHref(a)} className="block py-2 text-sm font-semibold leading-6 hover:text-brand">{a.titleTe}</Link>)}</div></div>
          <div className="rounded-lg bg-[#1b1712] p-5 text-white"><h3 className="text-lg font-black">స్పాట్ న్యూస్</h3><p className="mt-1 text-xs text-white/60">క్షణికాంశాలను వెంటనే తెలుసుకోండి.</p><Link href="/spot-news" className="mt-3 inline-block rounded bg-red-600 px-3 py-2 text-xs font-bold">చూడండి</Link></div>
        </aside>
      </div>
    </article>
  );
}