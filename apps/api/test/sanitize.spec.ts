import { sanitizeAdHtml, sanitizeAdsenseCode, sanitizePageHtml, sanitizeRichText } from '../src/common/utils/sanitize';

const GOOGLE_LOADER = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456" crossorigin="anonymous"></script>';
const PUSH_SNIPPET = '<ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-1234567890123456" data-ad-slot="1234567890"></ins><script>(adsbygoogle = window.adsbygoogle || []).push({});</script>';

describe('content sanitization', () => {
  it('strips scripts, event handlers and javascript: URLs from rich text and pages', () => {
    for (const sanitize of [sanitizeRichText, sanitizePageHtml]) {
      const dirty = '<p onclick="alert(1)">Hello</p><script>alert("xss")</script><a href="javascript:alert(1)">bad</a><img src="x" onerror="alert(1)"><iframe src="https://evil.example/embed"></iframe>';
      const clean = sanitize(dirty);
      expect(clean).not.toMatch(/<script|onclick|onerror|javascript:|evil\.example/i);
      expect(clean).toContain('<p>Hello</p>');
    }
  });

  it('keeps allowed rich text embeds while adding rel attributes to links', () => {
    const clean = sanitizeRichText('<p><a href="https://example.com">link</a></p><iframe src="https://www.youtube.com/embed/abc" title="video"></iframe>');
    expect(clean).toContain('href="https://example.com"');
    expect(clean).toContain('rel="noopener noreferrer nofollow"');
    expect(clean).toContain('src="https://www.youtube.com/embed/abc"');
    expect(clean).toContain('loading="lazy"');
  });

  it('reduces ad HTML to presentational markup and drops empty results', () => {
    expect(sanitizeAdHtml('<script>alert(1)</script>')).toBeNull();
    const clean = sanitizeAdHtml('<div class="ad" onclick="x"><a href="https://example.com" target="_blank">Visit</a><iframe src="https://evil.example"></iframe></div>');
    expect(clean).toContain('href="https://example.com"');
    expect(clean).not.toMatch(/onclick|<script|iframe|evil\.example/i);
  });

  it('accepts a Google AdSense loader and standard push snippet', () => {
    expect(sanitizeAdsenseCode(GOOGLE_LOADER)).toBe(GOOGLE_LOADER);
    expect(sanitizeAdsenseCode(GOOGLE_LOADER + PUSH_SNIPPET)).toBe(GOOGLE_LOADER + PUSH_SNIPPET);
  });

  it('rejects arbitrary scripts, handlers, javascript: URLs and embeds in AdSense code', () => {
    const rejected = [
      '<script>alert(1)</script>',
      '<script src="https://evil.example/ads.js" async></script>',
      '<script src="http://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js" async></script>',
      '<script src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js" onload="alert(1)" async></script>',
      '<script src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js" async>alert(1)</script>',
      GOOGLE_LOADER.replace('https://pagead2', 'https://evil.example/?pagead2'),
      GOOGLE_LOADER + '<img src="x" onerror="alert(1)">',
      GOOGLE_LOADER + '<iframe src="https://pagead2.googlesyndication.com"></iframe>',
      GOOGLE_LOADER + '<script>(adsbygoogle = window.adsbygoogle || []).push({});</script><a href="javascript:alert(1)">x</a>',
      PUSH_SNIPPET.split(PUSH_SNIPPET.slice(-1))[0] + '<script>alert(1)</script>',
      '',
    ];
    for (const snippet of rejected) expect(sanitizeAdsenseCode(snippet)).toBeNull();
  });
});
