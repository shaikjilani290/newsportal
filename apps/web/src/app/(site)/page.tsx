import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, Radio, Smartphone, TrendingUp } from 'lucide-react';
import { getConfig, serverApi, tenantContext } from '@/lib/server-api';
import type { HomePayload, ArticleSummary } from '@/lib/types';
import { HeroStory, ArticleCard, CategoryPill } from '@/components/article-card';
import { BreakingTicker } from '@/components/breaking-ticker';
import { SectionHeading } from '@/components/section-heading';
import { NewsletterBox } from '@/components/newsletter';
import { PlatformLanding } from '@/components/platform-landing';
import { articleHref, timeAgo } from '@/lib/format';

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

function CompactList({ items, numbered = false }: { items: ArticleSummary[]; numbered?: boolean }) {
  return (
    <div className="divide-y divide-line">
      {items.map((article, i) => (
        <Link key={article.id} href={articleHref(article)} className="group flex gap-3 py-3 first:pt-0 last:pb-0">
          {numbered ? <span className="w-6 shrink-0 text-xl font-black text-line">{String(i + 1).padStart(2, '0')}</span> : null}
          <div className="min-w-0">
            <CategoryPill article={article} />
            <h3 className="mt-0.5 line-clamp-2 text-[15px] font-bold leading-6 headline-link">{article.titleTe}</h3>
            <p className="mt-1 text-[11px] text-muted">{timeAgo(article.publishedAt)}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}

export default async function HomePage() {
  const tenant = await tenantContext();
  if (tenant.isPlatform) return <PlatformLanding />;
  const [config, home] = await Promise.all([getConfig(), serverApi<HomePayload>('/public/home')]);
  if (!config || !home) {
    return <div className="container-shell py-24 text-center"><h1 className="text-3xl font-black">ప్రచురణ కనుగొనబడలేదు</h1><p className="mt-2 text-muted">ఈ చిరునామా ఏ ప్రచురణకు చెందినది కాదు.</p></div>;
  }
  const lead = home.latest[0];
  const side = home.latest.slice(1, 5);
  const fresh = home.latest.slice(4, 8);
  return (
    <div>
      <BreakingTicker items={home.breaking} />
      <div className="container-shell py-5 md:py-7">
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div>
            {lead ? (
              <div className="grid gap-5 md:grid-cols-[1.55fr_1fr]">
                <HeroStory article={lead} />
                <div className="rounded-lg border border-line bg-white p-4">
                  <div className="mb-2 flex items-center justify-between border-b border-line pb-2">
                    <h2 className="text-sm font-black uppercase tracking-wider text-brand">తాజా అప్‌డేట్లు</h2>
                    <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
                  </div>
                  <CompactList items={side} />
                </div>
              </div>
            ) : null}
            <div className="mt-6 grid gap-4 sm:grid-cols-2 md:grid-cols-4">
              {fresh.map((a) => <ArticleCard key={a.id} article={a} showSummary={false} />)}
            </div>
          </div>
          <aside className="space-y-5">
            <div className="rounded-lg border border-line bg-white p-4">
              <div className="mb-3 flex items-center gap-2 border-b border-line pb-2 text-brand"><TrendingUp size={17} /><h2 className="text-sm font-black uppercase tracking-wider">అత్యధికంగా చదివినవి</h2></div>
              <CompactList items={home.popular.slice(0, 6)} numbered />
            </div>
            <NewsletterBox enabled={config.tenant.settings.newsletterEnabled !== false} />
            <Link href="/epaper" className="group block overflow-hidden rounded-lg border border-line bg-[#1b1712] p-5 text-white">
              <div className="flex items-center justify-between"><BookOpen className="text-amber-300" /><ArrowRight className="transition group-hover:translate-x-1" /></div>
              <h3 className="mt-4 text-2xl font-black">ఈ-పేపర్</h3>
              <p className="mt-1 text-sm text-white/60">పూర్తి పేపర్, పేజీల వారీగా చదవండి.</p>
            </Link>
            <Link href="/spot-news" className="group flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-red-600 text-white"><Radio size={18} /></span>
              <div><p className="font-bold text-red-800">స్పాట్ న్యూస్</p><p className="text-xs text-red-700/70">క్షణికాంశాలు, నేరుగా మీ చేతికి</p></div>
            </Link>
          </aside>
        </div>
      </div>

      {home.blocks.map((block) => (
        <section key={block.id} className="container-shell py-6">
          <SectionHeading title={block.titleTe} titleEn={block.titleEn} href={'/category/' + block.category.slug} color={block.category.color} />
          <div className="grid gap-5 md:grid-cols-[1.3fr_1fr]">
            {block.articles[0] ? <ArticleCard article={block.articles[0]} size="lg" /> : null}
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
              {block.articles.slice(1, 5).map((a) => <ArticleCard key={a.id} article={a} size="sm" />)}
            </div>
          </div>
        </section>
      ))}

      {home.photos.length ? (
        <section className="mt-4 bg-[#17140f] py-10 text-white">
          <div className="container-shell">
            <div className="mb-5 flex items-end justify-between border-b border-white/15 pb-3">
              <h2 className="text-2xl font-black">ఫొటోల్లో</h2>
              <Link href="/category/photo-gallery" className="text-xs text-white/60 hover:text-amber-300">అన్ని ఫొటోలు →</Link>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {home.photos.slice(0, 4).map((a) => (
                <Link key={a.id} href={articleHref(a)} className="group relative aspect-[4/3] overflow-hidden rounded-md bg-white/10">
                  {a.imageUrl ? <img src={a.image?.url ?? a.imageUrl} alt={a.titleTe} className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-105" loading="lazy" /> : null}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent" />
                  <h3 className="absolute bottom-0 line-clamp-3 p-3 text-sm font-bold leading-5">{a.titleTe}</h3>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <div className="container-shell grid gap-6 py-10 md:grid-cols-[1fr_340px]">
        <section>
          <SectionHeading title="ఇతర ముఖ్య వార్తలు" titleEn="More news" href="/search" />
          <div className="grid gap-4 sm:grid-cols-2">
            {home.latest.slice(2, 8).map((a) => <ArticleCard key={a.id} article={a} />)}
          </div>
        </section>
        <aside className="space-y-5">
          {home.epaper ? (
            <div className="rounded-lg border border-line bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">నేటి ఈ-పేపర్</p>
              <h3 className="mt-2 text-lg font-bold">{home.epaper.editionName}</h3>
              <p className="text-xs text-muted">{home.epaper.publishDate}</p>
              <Link href={'/epaper/' + home.epaper.id} className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-brand">చదవండి <ArrowRight size={14} /></Link>
            </div>
          ) : null}
          <div className="rounded-lg border border-line bg-[#f5efe3] p-5">
            <Smartphone className="text-brand" size={22} />
            <h3 className="mt-2 text-lg font-bold">యాప్‌లా ఇన్‌స్టాల్ చేసుకోండి</h3>
            <p className="mt-1 text-sm text-muted">మొబైల్ బ్రౌజర్ మెనూలో “Add to Home screen” ఎంచుకోండి. ఆఫ్‌లైన్‌లోనూ ముఖ్యాంశాలు చదవవచ్చు.</p>
          </div>
          <div className="rounded-lg border border-line bg-white p-5">
            <h3 className="font-bold">మీ జిల్లా</h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {config.districts.slice(0, 12).map((d) => <Link key={d.id} href={'/district/' + d.slug} className="rounded-full border border-line px-2.5 py-1 text-xs hover:border-brand hover:text-brand">{d.name}</Link>)}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}