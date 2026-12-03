import { expect, test } from '@playwright/test';

const PUBLICATION = process.env.E2E_PUBLICATION_NAME ?? 'డెమో వార్త';

test.describe('reader experience', () => {
  test('home page shows the publication, headlines and a readable article', async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toContainText(PUBLICATION);
    const articleLinks = page.locator('article a[href*="/telugu-news/"]');
    expect(await articleLinks.count()).toBeGreaterThan(3);
    const href = await articleLinks.first().getAttribute('href');
  expect(href).toBeTruthy();
  await page.goto(href as string);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByRole('article').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
    const jsonLd = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(jsonLd).toContain('NewsArticle');
  });

  test('search, category and e-paper routes render server-side content', async ({ page }) => {
    await page.goto('/search?q=వార్త');
    await expect(page.locator('main')).toBeVisible();
    await page.goto('/epaper');
    await expect(page.locator('body')).toContainText('ఈ-పేపర్');
    const edition = page.locator('a[href^="/epaper/"]').first();
    if (await edition.count()) {
      await edition.click();
      await expect(page.locator('main')).toBeVisible();
    }
  });

  test('PWA manifest and service worker are tenant-branded', async ({ request }) => {
    const manifestResponse = await request.get('/manifest.webmanifest');
    expect(manifestResponse.status()).toBe(200);
    const manifest = (await manifestResponse.json()) as { name: string; icons: Array<{ src: string }>; start_url: string };
    expect(manifest.name.length).toBeGreaterThan(3);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    expect(manifest.start_url).toBe('/?source=pwa');
    const sw = await request.get('/sw.js');
    expect(sw.status()).toBe(200);
    expect(await sw.text()).toContain('addEventListener');
  });

  test('unknown routes return the branded 404 instead of a stack trace', async ({ page }) => {
    const response = await page.goto('/this-page-does-not-exist');
    expect(response?.status()).toBe(404);
    await expect(page.locator('body')).not.toContainText('at Object.');
  });
});