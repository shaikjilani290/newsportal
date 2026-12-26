import sanitizeHtml from 'sanitize-html';

const BASE_TAGS = sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2', 'figure', 'figcaption']);

/** Shared sanitizer for staff-authored rich text (articles, static pages, ads). */
export const RICH_TEXT_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: BASE_TAGS.concat(['iframe', 'video', 'source', 'audio']),
  allowedAttributes: {
    ...sanitizeHtml.defaults.allowedAttributes,
    '*': ['class', 'style', 'dir', 'lang'],
    img: ['src', 'srcset', 'alt', 'title', 'width', 'height', 'loading'],
    a: ['href', 'name', 'target', 'rel'],
    iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder', 'title', 'loading'],
    video: ['src', 'poster', 'controls', 'width', 'height'],
    source: ['src', 'type'],
    audio: ['src', 'controls'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https', 'data'] },
  allowProtocolRelative: false,
  allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'player.vimeo.com', 'www.instagram.com', 'platform.twitter.com'],
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow' }),
    iframe: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: 'lazy' } }),
  },
};

/** Sanitizer for static pages: same policy, no audio/video embeds. */
export const PAGE_HTML_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2', 'figure', 'figcaption', 'iframe']),
  allowedAttributes: {
    ...sanitizeHtml.defaults.allowedAttributes,
    a: ['href', 'name', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height', 'loading'],
    iframe: ['src', 'width', 'height', 'allowfullscreen', 'title', 'loading'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'player.vimeo.com'],
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow' }),
    iframe: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: 'lazy' } }),
  },
};

/** Sanitizer for ad HTML: only simple presentational markup and links/images. */
export const AD_HTML_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ['a', 'img', 'div', 'span', 'p', 'strong', 'em', 'br'],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height'],
    '*': ['class', 'style'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https', 'data'] },
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow sponsored' }),
  },
};

export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, RICH_TEXT_OPTIONS);
}

export function sanitizePageHtml(html: string): string {
  return sanitizeHtml(html, PAGE_HTML_OPTIONS);
}

export function sanitizeAdHtml(html: string): string | null {
  const cleaned = sanitizeHtml(html, AD_HTML_OPTIONS).trim();
  return cleaned ? cleaned : null;
}

const ADSENSE_SCRIPT_HOSTS = new Set(['pagead2.googlesyndication.com', 'googleads.g.doubleclick.net']);
const ADSENSE_PUSH_PATTERN = /^\(\s*adsbygoogle\s*=\s*window\.adsbygoogle\s*\|\|\s*\[\]\s*\)\.push\(\s*\{\s*\}\s*\)\s*;?$/;

function isAllowedAdsenseScript(attrs: string, body: string): boolean {
  if (/\son[a-z]+\s*=/i.test(attrs)) return false;
  const srcMatch = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(attrs);
  if (srcMatch) {
    let url: URL;
    try {
      url = new URL(srcMatch[1]);
    } catch {
      return false;
    }
    if (url.protocol !== 'https:') return false;
    if (!ADSENSE_SCRIPT_HOSTS.has(url.hostname)) return false;
    if (!/\basync\b/i.test(attrs)) return false;
    return body.trim() === '';
  }
  return ADSENSE_PUSH_PATTERN.test(body.trim());
}

/**
 * AdSense snippets are a Google loader `<script>` plus (optionally) an `<ins>`
 * unit and the `(adsbygoogle = window.adsbygoogle || []).push({})` inline call.
 * Anything else — event handlers, javascript: URLs, unknown scripts or embeds —
 * rejects the snippet so no arbitrary script can be stored or rendered.
 */
export function sanitizeAdsenseCode(code: string): string | null {
  const trimmed = code.trim();
  if (!trimmed || trimmed.length > 5000) return null;
  if (/\son[a-z]+\s*=/i.test(trimmed)) return null;
  if (/javascript\s*:/i.test(trimmed)) return null;
  if (/<\s*(iframe|object|embed|form|link|style|meta|base)\b/i.test(trimmed)) return null;
  let scripts = 0;
  const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  for (const match of trimmed.matchAll(scriptPattern)) {
    scripts += 1;
    if (!isAllowedAdsenseScript(match[1] ?? '', match[2] ?? '')) return null;
  }
  if (scripts === 0) return null;
  // Reject executable content outside script tags (e.g. `<img onerror=...>`).
  const outside = trimmed.replace(scriptPattern, '').replace(/<\/?\s*ins\b[^>]*>/gi, '');
  if (/<\s*\/?\s*[a-z][^>]*>/i.test(outside)) return null;
  return trimmed;
}
