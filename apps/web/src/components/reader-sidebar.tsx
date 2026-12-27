import Link from 'next/link';
import { ArrowRight, BookOpen, Smartphone } from 'lucide-react';
import { NewsletterBox } from '@/components/newsletter';
import { LangText, TimeAgo } from '@/components/lang-text';
import type { ArticleSummary, Category } from '@/lib/types';
import { articleHref } from '@/lib/format';

/** Editorial reader-services sidebar: newsletter, popular headlines,
 *  e-paper, trending topics and PWA install — rule-separated blocks,
 *  no heavy cards. */
export function ReaderSidebar({
  popular,
  epaper,
  categories,
  newsletterEnabled,
}: {
  popular: ArticleSummary[];
  epaper: { id: string; editionName: string; publishDate: string; status: string } | null;
  categories: Category[];
  newsletterEnabled: boolean;
}) {
  return (
    <aside className="es-sidebar">
      <NewsletterBox variant="editorial" title="The Daily Brief" enabled={newsletterEnabled} />

      {popular.length ? (
        <section className="es-side">
          <h3 className="es-side-title">Popular headlines</h3>
          <ol className="es-popular">
            {popular.map((article, index) => (
              <li key={article.id}>
                <span className="es-popular-num" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <div className="min-w-0">
                  <Link href={articleHref(article)} className="es-popular-link line-clamp-3">
                    <LangText te={article.titleTe} en={article.titleEn} />
                  </Link>
                  <span className="es-time mt-1.5 block"><TimeAgo value={article.publishedAt} /></span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="es-side">
        <h3 className="es-side-title">E-paper</h3>
        {epaper ? (
          <div className="es-epaper">
            <BookOpen size={18} aria-hidden="true" />
            <div className="min-w-0">
              <p className="es-epaper-name">{epaper.editionName}</p>
              <p className="es-time mt-1">{epaper.publishDate}</p>
              <Link href={'/epaper/' + epaper.id} className="es-more mt-2 inline-flex">
                Read edition
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        ) : (
          <Link href="/epaper" className="es-epaper group">
            <BookOpen size={18} aria-hidden="true" />
            <div className="min-w-0">
              <p className="es-epaper-name"><LangText te="ఈ-పేపర్" en="E-paper" /></p>
              <p className="es-time mt-1"><LangText te="పూర్తి పేపర్, పేజీల వారీగా చదవండి." en="Read the full paper, page by page." /></p>
            </div>
          </Link>
        )}
      </section>

      <section className="es-side">
        <h3 className="es-side-title">Trending topics</h3>
        <div className="es-chips">
          {categories.slice(0, 10).map((category) => (
            <Link key={category.id} href={'/category/' + category.slug} className="es-chip">
              {category.nameEn}
            </Link>
          ))}
        </div>
      </section>

      <section className="es-side">
        <h3 className="es-side-title">Install the app</h3>
        <div className="es-pwa">
          <Smartphone size={18} aria-hidden="true" />
          <p className="es-pwa-text">
            <LangText
              te="యాప్‌లా ఇన్‌స్టాల్ చేసుకోండి. మొబైల్ బ్రౌజర్ మెనూలో “Add to Home screen” ఎంచుకోండి. ఆఫ్‌లైన్‌లోనూ ముఖ్యాంశాలు చదవవచ్చు."
              en="Install it like an app. Choose “Add to Home screen” from your mobile browser menu. Read the headlines even offline."
            />
          </p>
        </div>
      </section>
    </aside>
  );
}
