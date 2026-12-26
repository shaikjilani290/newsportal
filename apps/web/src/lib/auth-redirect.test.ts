import { describe, expect, it } from 'vitest';
import { landingPath, postLoginPath, requestedNext } from './auth-redirect';

describe('post-login redirect safety', () => {
  it('sanitizes the next query parameter', () => {
    expect(requestedNext('?next=%2Fadmin%2Farticles%3Ftab%3D1')).toBe('/admin/articles?tab=1');
    expect(requestedNext('?next=https%3A%2F%2Fevil.com')).toBe('');
    expect(requestedNext('?next=%2F%2Fevil.com')).toBe('');
    expect(requestedNext('?next=%2F%5Cevil.com')).toBe('');
    expect(requestedNext('')).toBe('');
  });

  it('keeps each role inside its own console', () => {
    expect(landingPath('super_admin')).toBe('/superadmin');
    expect(landingPath('editor')).toBe('/admin');
    expect(landingPath('reader')).toBe('/account');
    expect(postLoginPath('editor', '?next=%2Fadmin%2Farticles')).toBe('/admin/articles');
    expect(postLoginPath('editor', '?next=%2Fsuperadmin%2Ftenants')).toBe('/admin');
    expect(postLoginPath('super_admin', '?next=%2Fsuperadmin%2Ftenants')).toBe('/superadmin/tenants');
    expect(postLoginPath('super_admin', '?next=%2Fadmin')).toBe('/superadmin');
    expect(postLoginPath('reader', '?next=%2Faccount')).toBe('/account');
    expect(postLoginPath('reader', '?next=%2Fadmin')).toBe('/account');
  });

  it('rejects open redirects for every role', () => {
    for (const role of ['super_admin', 'editor', 'reader']) {
      for (const next of ['https://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)']) {
        const search = '?next=' + encodeURIComponent(next);
        expect(postLoginPath(role, search)).toBe(landingPath(role));
      }
    }
  });
});
