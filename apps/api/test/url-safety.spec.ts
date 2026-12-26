import { isSafeHttpUrl, isSafeRedirectPath, safeHttpUrl, safeRedirectPath, urlProtocol, articleSchema, spotNewsSchema, menuItemSchema, settingsSchema, adSchema, pushSchema, redirectSchema, videoSchema } from '@news/shared';

const uuid = '00000000-0000-4000-8000-000000000000';

describe('shared URL safety helpers', () => {
  it('accepts same-origin relative paths and normalizes them', () => {
    expect(safeRedirectPath('/admin/articles?tab=1#top')).toBe('/admin/articles?tab=1#top');
    expect(safeRedirectPath(' /superadmin/tenants ')).toBe('/superadmin/tenants');
    expect(isSafeRedirectPath('/admin')).toBe(true);
    expect(isSafeRedirectPath('/admin/../superadmin')).toBe(false);
  });

  it('rejects protocol-relative, backslash, scheme and control-character redirects', () => {
    for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', 'admin', '', '/a\u0000b', '/a\r\nb', '/..//evil.com']) {
      expect(safeRedirectPath(bad, '/fallback')).toBe('/fallback');
    }
  });

  it('validates only credential-free http(s) URLs', () => {
    expect(isSafeHttpUrl('https://example.com/path?q=1')).toBe(true);
    expect(isSafeHttpUrl('http://example.com')).toBe(true);
    expect(safeHttpUrl(' https://example.com ', { fallback: null })).toBe('https://example.com');
    for (const bad of ['javascript:alert(1)', 'data:text/html,<script>', '//example.com', '/relative', 'https://user:pass@example.com', 'https://example.com\\@evil.com', 'ftp://example.com', 'https://example.com/\n']) {
      expect(isSafeHttpUrl(bad)).toBe(false);
    }
    expect(safeHttpUrl('nope', { fallback: null })).toBeNull();
    expect(urlProtocol('https://example.com')).toBe('https:');
    expect(urlProtocol('not a url')).toBe('');
  });
});

describe('shared schema URL validation', () => {
  const baseArticle = {
    titleTe: 'పరీక్ష వార్త', bodyTe: '<p>విషయం</p>', categoryId: uuid,
  };

  it('rejects unsafe canonical, media, menu, ad, push, redirect and video URLs', () => {
    expect(articleSchema.safeParse({ ...baseArticle, canonicalUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(articleSchema.safeParse({ ...baseArticle, canonicalUrl: 'https://example.com/news' }).success).toBe(true);
    expect(spotNewsSchema.safeParse({ headlineTe: 'పరీక్ష శీర్షిక', summaryTe: 'ఇది పది అక్షరాల కంటే ఎక్కువ ఉన్న సారాంశం', categoryId: uuid, videoUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(menuItemSchema.safeParse({ labelTe: 'హోమ్', url: '//evil.com' }).success).toBe(false);
    expect(menuItemSchema.safeParse({ labelTe: 'హోమ్', url: '/category/news' }).success).toBe(true);
    expect(menuItemSchema.safeParse({ labelTe: 'బయట', url: 'https://example.com' }).success).toBe(true);
    expect(settingsSchema.safeParse({ social: { facebook: 'https://facebook.com/x', bad: 'javascript:alert(1)' } }).success).toBe(false);
    expect(settingsSchema.safeParse({ liveTvUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(adSchema.safeParse({ name: 'Ad', slot: 'header', type: 'image', targetUrl: 'data:text/html,x' }).success).toBe(false);
    expect(pushSchema.safeParse({ title: 'శీర్షిక', body: 'సందేశం', url: '//evil.com' }).success).toBe(false);
    expect(pushSchema.safeParse({ title: 'శీర్షిక', body: 'సందేశం', url: '/news' }).success).toBe(true);
    expect(redirectSchema.safeParse({ fromPath: '//evil.com', toPath: '/new' }).success).toBe(false);
    expect(redirectSchema.safeParse({ fromPath: '/old', toPath: 'javascript:alert(1)' }).success).toBe(false);
    expect(redirectSchema.safeParse({ fromPath: '/old', toPath: '/new' }).success).toBe(true);
    expect(videoSchema.safeParse({ titleTe: 'వీడియో', source: 'youtube', sourceUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(videoSchema.safeParse({ titleTe: 'వీడియో', source: 'youtube', sourceUrl: 'https://youtu.be/abc' }).success).toBe(true);
  });
});
