import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getConfig, serverApi, tenantContext } from '@/lib/server-api';
import type { HomePayload, ArticleSummary, Paginated } from '@/lib/types';
import { BreakingBar } from '@/components/breaking-bar';
import { PlatformLanding } from '@/components/platform-landing';
import { MobileHome } from '@/components/mobile/mobile-home';
import { LocationSelect } from '@/components/location-select';
import { StoryImage } from '@/components/story-image';
import {
  AroundLocation,
  CategorySplitSection,
  EditorialSectionHeader,
  EditorialStoryCard,
  LatestNewsFeed,
} from '@/components/editorial-sections';
import { PhotoGalleryStrip } from '@/components/photo-gallery-strip';
import { ReaderSidebar } from '@/components/reader-sidebar';
import { LangText, TimeAgo } from '@/components/lang-text';
import { articleHref } from '@/lib/format';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const config = await getConfig();
  if (!config) return { title: 'Telugu News Platform' };
  const s = config.tenant.settings;
  return {
    title: { absolute: s.seoTitle ?? config.tenant.name },
    description: s.seoDescription ?? s.aboutTe ?? 'తాజా తెలుగు వార్తలు',
    openGraph: { title: s.seoTitle ?? config.tenant.name, description: s.seoDescription ?? '', type: 'website' },
  };
}

export default async function HomePage() {
  const tenant = await tenantContext();
  if (tenant.isPlatform) return <PlatformLanding />;
  const [config, home, feedPage1, feedPage2] = await Promise.all([
    getConfig(),
    serverApi<HomePayload>('/public/home'),
    serverApi<Paginated<ArticleSummary>>('/public/articles?pageSize=50&page=1'),
    serverApi<Paginated<ArticleSummary>>('/public/articles?pageSize=50&page=2'),
  ]);
  if (!config || !home) {
    return <div className="container-shell py-24 text-center"><h1 className="text-3xl font-black">ప్రచురణ కనుగొనబడలేదు</h1><p className="mt-2 text-muted">ఈ చిరునామా ఏ ప్రచురణకు చెందినది కాదు.</p></div>;
  }

  const dedupe = (articles: ArticleSummary[]) => {
    const seen = new Set<string>();
    const out: ArticleSummary[] = [];
    for (const article of articles) {
      if (!seen.has(article.id)) { seen.add(article.id); out.push(article); }
    }
    return out;
  };

  // Editorial column assignment: every story is rendered once on the page.
  const pool: ArticleSummary[] = dedupe([
    ...home.latest,
    ...home.popular,
    ...home.blocks.flatMap((b) => b.articles),
  ]);
  const used = new Set<string>();
  const pick = (
    count: number,
    filter: (article: ArticleSummary) => boolean = () => true,
    source: ArticleSummary[] = pool,
  ) => {
    const out: ArticleSummary[] = [];
    for (const article of source) {
      if (out.length >= count) break;
      if (used.has(article.id) || !filter(article)) continue;
      out.push(article);
      used.add(article.id);
    }
    return out;
  };

  const lead = pick(1)[0] ?? null;
  const around = pick(3, (article) => article.district?.slug === 'hyderabad');
  if (around.length < 3) around.push(...pick(3 - around.length, (article) => Boolean(article.district)));
  if (around.length < 3) around.push(...pick(3 - around.length));
  const side = pick(2);
  const brief = pick(3);

  // Below-the-fold sections draw from the full published feed (paged at the
  // API cap of 50), skipping anything already rendered above.
  const feed = dedupe([...(feedPage1?.items ?? []), ...(feedPage2?.items ?? [])]);
  const source = feed.length >= 12 ? feed : pool;
  const cat = (slug: string) => (article: ArticleSummary) => article.category?.slug === slug;

  const politics = pick(5, cat('politics'), source);
  const cinema = pick(4, cat('cinema'), source);
  const sports = pick(4, cat('sports'), source);
  const business = pick(4, cat('business'), source);
  const technology = pick(4, cat('technology'), source);
  const telangana = pick(4, cat('telangana'), source);
  const andhra = pick(4, cat('andhra-pradesh'), source);

  const galleryPool = dedupe([...home.photos, ...source.filter(cat('photo-gallery'))]);
  const gallery = pick(Math.min(galleryPool.length, 6), () => true, galleryPool);
  const latestRows = pick(7, () => true, source);
  const popularRows = pick(3, () => true, dedupe([...home.popular, ...[...source].sort((a, b) => b.views - a.views)]));

  const categoryMap = Object.fromEntries(config.categories.map((c) => [c.slug, c.nameTe]));

  return (
    <div>
      <div className="md:hidden"><MobileHome categoryMap={categoryMap} /></div>
      <div className="hidden md:block">
        <BreakingBar items={home.breaking} />

        <div className="editorial-shell pb-4 pt-6 md:pt-7">
          <div className="ed-grid">
            {/* Left: featured hero */}
            {lead ? (
              <article className="min-w-0">
                <Link href={articleHref(lead)} className="ed-hero-link group block">
                  <div className="ed-hero-media">
                    <StoryImage article={lead} eager className="h-full w-full object-cover" />
                    <div className="ed-hero-scrim" />
                    <div className="absolute inset-x-0 bottom-0 p-5 md:p-6 lg:p-7">
                      <span className="ed-hero-rule" aria-hidden="true" />
                      <h1 className="ed-hero-title mt-3 line-clamp-3 text-[clamp(44px,3.6vw,70px)]"><LangText te={lead.titleTe} en={lead.titleEn} /></h1>
                      {lead.summaryTe || lead.summaryEn ? <p className="ed-hero-desc mt-3 line-clamp-2 text-[clamp(14px,0.9vw,17px)]"><LangText te={lead.summaryTe ?? ''} en={lead.summaryEn} /></p> : null}
                    </div>
                  </div>
                </Link>
              </article>
            ) : null}

            {/* Middle: exactly two stacked supporting stories */}
            <div className="ed-supporting">
              {side.map((article) => (
                <article key={article.id} className="ed-supporting-story">
                  <Link href={articleHref(article)} className="ed-story-link group">
                    <div className="ed-story-media">
                      <StoryImage article={article} className="h-full w-full object-cover" />
                    </div>
                    <h2 className="ed-story-title mt-2 line-clamp-2 text-[clamp(19px,1.3vw,25px)]"><LangText te={article.titleTe} en={article.titleEn} /></h2>
                    {article.summaryTe || article.summaryEn ? (
                      <p className="ed-story-desc mt-1 line-clamp-2 text-[clamp(13px,0.85vw,15px)]">
                        <LangText te={article.summaryTe ?? ''} en={article.summaryEn} />
                        <span className="ed-story-time"> · <TimeAgo value={article.publishedAt} /></span>
                      </p>
                    ) : (
                      <p className="ed-story-time mt-1 text-[clamp(11px,0.75vw,13px)]"><TimeAgo value={article.publishedAt} /></p>
                    )}
                  </Link>
                </article>
              ))}
            </div>

            {/* Right: The Brief */}
            <aside className="ed-brief">
              <h2 className="ed-section-title text-[clamp(32px,2.4vw,44px)]">The Brief</h2>
              <div className="ed-section-underline mt-2.5" />
              <div className="mt-4">
                {brief.map((article) => (
                  <article key={article.id} className="ed-brief-item">
                    <Link href={articleHref(article)} className="group block">
                      <h3 className="ed-brief-title line-clamp-2 text-[clamp(19px,1.25vw,24px)]"><LangText te={article.titleTe} en={article.titleEn} /></h3>
                      {article.summaryTe || article.summaryEn ? <p className="ed-brief-desc mt-1 line-clamp-2 text-[clamp(12.5px,0.82vw,14px)]"><LangText te={article.summaryTe ?? ''} en={article.summaryEn} /></p> : null}
                      <p className="ed-story-time mt-1 text-[clamp(11px,0.7vw,12px)]"><TimeAgo value={article.publishedAt} /></p>
                    </Link>
                  </article>
                ))}
              </div>
            </aside>
          </div>

          {/* Around You — three equal landscape stories with location detail */}
          <section className="mt-6 border-t-[3px] border-ink pt-4">
            <EditorialSectionHeader
              title="Around you"
              dash={false}
              right={
                <Link href="/spot-news" className="ed-pulse-btn">
                  Read in Pulse <ArrowRight size={15} />
                </Link>
              }
            >
              <AroundLocation>
                <LocationSelect districts={config.districts} defaultValue="hyderabad" />
              </AroundLocation>
            </EditorialSectionHeader>
            <div className="es-around-grid">
              {around.map((article) => (
                <article key={article.id} className="min-w-0">
                  <Link href={articleHref(article)} className="es-around-link group block">
                    <div className="es-around-media">
                      <StoryImage article={article} className="h-full w-full object-cover" />
                    </div>
                    <h3 className="es-around-title mt-3 line-clamp-2"><LangText te={article.titleTe} en={article.titleEn} /></h3>
                    {article.summaryTe || article.summaryEn ? <p className="es-around-desc mt-1.5 line-clamp-2"><LangText te={article.summaryTe ?? ''} en={article.summaryEn} /></p> : null}
                    <p className="es-time mt-1.5">
                      <TimeAgo value={article.publishedAt} />
                    </p>
                  </Link>
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* Politics — two image-led stories + a column of compact stories */}
        {politics.length ? (
          <section className="editorial-shell es-sec">
            <EditorialSectionHeader title="Politics" href="/category/politics" />
            <div className="es-cols">
              {politics[0] ? <EditorialStoryCard article={politics[0]} /> : null}
              {politics[1] ? <EditorialStoryCard article={politics[1]} /> : null}
              {politics.length > 2 ? (
                <div className="es-stack">
                  {politics.slice(2).map((article) => (
                    <EditorialStoryCard key={article.id} article={article} variant="compact" />
                  ))}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* Cinema | Sports */}
        {cinema.length || sports.length ? (
          <section className="editorial-shell es-sec">
            <div className="es-pair">
              <CategorySplitSection title="Cinema" href="/category/cinema" articles={cinema} />
              <CategorySplitSection title="Sports" href="/category/sports" articles={sports} />
            </div>
          </section>
        ) : null}

        {/* Business | Technology */}
        {business.length || technology.length ? (
          <section className="editorial-shell es-sec">
            <div className="es-pair">
              <CategorySplitSection title="Business" href="/category/business" articles={business} />
              <CategorySplitSection title="Technology" href="/category/technology" articles={technology} />
            </div>
          </section>
        ) : null}

        {/* Telangana | Andhra Pradesh */}
        {telangana.length || andhra.length ? (
          <section className="editorial-shell es-sec">
            <div className="es-pair">
              <CategorySplitSection title="Telangana" href="/category/telangana" articles={telangana} />
              <CategorySplitSection title="Andhra Pradesh" href="/category/andhra-pradesh" articles={andhra} />
            </div>
          </section>
        ) : null}

        {/* In Pictures — dark gallery strip with nav controls */}
        <PhotoGalleryStrip items={gallery} />

        {/* Latest news (~70%) + reader services sidebar (~30%) */}
        <section className="editorial-shell es-sec pb-12">
          <div className="es-latest-grid">
            <LatestNewsFeed articles={latestRows} />
            <ReaderSidebar
              popular={popularRows}
              epaper={home.epaper}
              categories={config.categories}
              newsletterEnabled={config.tenant.settings.newsletterEnabled !== false}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
