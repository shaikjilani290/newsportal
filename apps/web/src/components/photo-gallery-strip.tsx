'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { ArticleSummary } from '@/lib/types';
import { articleHref } from '@/lib/format';
import { StoryImage } from '@/components/story-image';
import { LangText } from '@/components/lang-text';

const VISIBLE = 4;

/** Premium "In Pictures" strip: dark background, four landscape photos in a
 *  row with headline overlays, prev/next controls only when there are more
 *  images than fit, adaptive columns when fewer are available. */
export function PhotoGalleryStrip({ items, href = '/category/photo-gallery' }: { items: ArticleSummary[]; href?: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  if (!items.length) return null;

  const paged = items.length > VISIBLE;
  const scrollBy = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({ left: direction * track.clientWidth, behavior: 'smooth' });
  };
  // Fewer images than the row: equal columns fill the width, no empty gaps.
  const adaptiveStyle = paged ? undefined : { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` };

  return (
    <section className="es-gallery">
      <div className="editorial-shell">
        <div className="es-gallery-head">
          <div>
            <h2 className="es-gallery-title">In Pictures</h2>
            <span className="es-dash mt-2.5" aria-hidden="true" />
          </div>
          <Link href={href} className="es-gallery-more">
            All photo stories
            <ArrowRight size={14} />
          </Link>
        </div>
        <div className="es-gallery-wrap">
          <div
            ref={trackRef}
            className={paged ? 'es-gallery-track is-paged' : 'es-gallery-track'}
            style={adaptiveStyle}
          >
            {items.map((article) => (
              <Link key={article.id} href={articleHref(article)} className="es-gallery-item group">
                <StoryImage article={article} className="h-full w-full object-cover" />
                <span className="es-gallery-scrim" aria-hidden="true" />
                <span className="es-gallery-caption line-clamp-2"><LangText te={article.titleTe} en={article.titleEn} /></span>
              </Link>
            ))}
          </div>
          {paged ? (
            <>
              <button type="button" className="es-gallery-nav is-prev" onClick={() => scrollBy(-1)} aria-label="Previous photos">
                <ArrowLeft size={18} />
              </button>
              <button type="button" className="es-gallery-nav is-next" onClick={() => scrollBy(1)} aria-label="More photos">
                <ArrowRight size={18} />
              </button>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
