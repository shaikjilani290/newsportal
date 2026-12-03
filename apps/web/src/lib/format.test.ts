import { describe, expect, it } from 'vitest';
import { articleHref, compactNumber, initials, stripHtml } from './format';

describe('format helpers', () => {
  it('builds canonical article links with a category fallback', () => {
    expect(articleHref({ slug: 'kurnool-rain', id: 'abc', category: { slug: 'districts' } })).toBe('/telugu-news/districts/kurnool-rain-abc');
    expect(articleHref({ slug: 'breaking', id: 'xyz', category: null })).toBe('/telugu-news/news/breaking-xyz');
  });

  it('formats compact counts without losing the raw small values', () => {
    expect(compactNumber(0)).toBe('0');
    expect(compactNumber(999)).toBe('999');
    expect(compactNumber(1500)).toBe('1.5K');
    expect(compactNumber(2_400_000)).toBe('2.4M');
  });

  it('strips markup and collapses whitespace', () => {
    expect(stripHtml('<p>తెలుగు <b>వార్త</b></p>  <p>వివరాలు</p>')).toBe('తెలుగు వార్త వివరాలు');
  });

  it('derives at most two uppercase initials', () => {
    expect(initials('sita rama raju')).toBe('SR');
    expect(initials('editor')).toBe('E');
  });
});
