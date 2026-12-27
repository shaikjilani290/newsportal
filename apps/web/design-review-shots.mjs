import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'http://demo.localtest.me:3000';
const DIR = join(process.cwd(), '..', '..', 'docs', 'screenshots', 'review');
mkdirSync(DIR, { recursive: true });

const ARTICLE = BASE + '/telugu-news/politics/digital-services-expand-in-local-languages-1005-ecd6b799-c7de-47b9-958b-9b5ab3a2a4f0';

const prefs = (over = {}) => ({
  language: 'te', theme: 'light', viewMode: 'short', state: '', district: '', area: '',
  categories: [], breakingAlerts: false, dailyDigest: false, epaperAlerts: false, ...over,
});

const BOOKMARKS = [
  {
    id: 'fbac408f-9aa2-4304-9c4e-a0a64ca347d5', titleTe: 'సంపాదకీయం: స్థానిక వార్తల శక్తి',
    titleEn: 'State budget prioritises education and health',
    slug: 'state-budget-prioritises-education-and-health-1005-fbac408f-9aa2-4304-9c4e-a0a64ca347d5',
    categorySlug: 'politics', publishedAt: '2026-12-24T07:52:46.000Z', savedAt: '2026-12-26T10:00:00.000Z',
    imageUrl: '/api/media/demo/cover-politics-1600.webp',
  },
  {
    id: 'ecd6b799-c7de-47b9-958b-9b5ab3a2a4f0', titleTe: 'డిజిటల్ సేవలు స్థానిక భాషలలో విస్తరణ',
    titleEn: 'Digital services expand in local languages',
    slug: 'digital-services-expand-in-local-languages-1005-ecd6b799-c7de-47b9-958b-9b5ab3a2a4f0',
    categorySlug: 'politics', publishedAt: '2026-12-24T12:52:46.000Z', savedAt: '2026-12-26T09:00:00.000Z',
    imageUrl: '/api/media/demo/cover-technology-1600.webp',
  },
];

const checks = [];

async function shot(browser, name, { url, width = 390, height = 844, dsf = 2, mobile = width < 600, p, bookmarks, admin, actions }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage();
  const record = { name, url, overflow: null, brokenImages: [], pageErrors: [] };
  page.on('pageerror', (error) => record.pageErrors.push(error.message.slice(0, 140)));

  if (p || bookmarks) {
    await page.addInitScript(([prefs, bookmarks]) => {
      if (prefs) localStorage.setItem('tn:demo:prefs', JSON.stringify(prefs));
      if (bookmarks) localStorage.setItem('tn:demo:bookmarks', JSON.stringify(bookmarks));
    }, [p ?? null, bookmarks ?? null]);
  }

  if (admin) {
    await page.goto(BASE + '/login', { waitUntil: 'load', timeout: 120000 });
    await page.getByLabel('ఇమెయిల్').fill(admin.email);
    await page.getByLabel('పాస్‌వర్డ్').fill(admin.password);
    await page.getByRole('button', { name: 'సైన్ ఇన్' }).click();
    await page.waitForURL(/\/(admin|superadmin)/, { timeout: 30000 });
  }

  await page.goto(url.startsWith('http') ? url : BASE + url, { waitUntil: 'load', timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  if (actions) await actions(page);

  record.overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  record.brokenImages = await page.evaluate(() =>
    Array.from(document.images)
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.currentSrc || img.src).slice(0, 8));
  await page.screenshot({ path: join(DIR, name + '.png'), fullPage: false });
  checks.push(record);
  console.log('shot', name, record.overflow.scrollWidth > record.overflow.innerWidth + 1 ? '(H-OVERFLOW)' : '', record.brokenImages.length ? '(BROKEN-IMAGES)' : '');
  await context.close();
}

const browser = await chromium.launch();
const ADMIN = { email: 'admin@demo.test', password: 'DemoAdmin#2026' };

// Mobile — light, Telugu, swipe deck
await shot(browser, 'm01-home-swipe-te-light', { url: '/', p: prefs() });
// Mobile — dark + English swipe deck
await shot(browser, 'm02-home-swipe-en-dark', { url: '/', p: prefs({ language: 'en', theme: 'dark' }) });
// Mobile — list layout
await shot(browser, 'm03-home-list-te-light', { url: '/', p: prefs({ viewMode: 'list' }) });
// Mobile — discover / section picker
await shot(browser, 'm04-discover-categories-te', { url: '/categories', p: prefs() });
// Mobile — category article listing
await shot(browser, 'm05-category-politics-te', { url: '/category/politics', p: prefs() });
// Mobile — local news
await shot(browser, 'm06-local-te-light', { url: '/local', p: prefs() });
// Mobile — bookmarks with saved stories
await shot(browser, 'm07-bookmarks-te-light', { url: '/bookmarks', p: prefs(), bookmarks: BOOKMARKS });
// Mobile — profile (feed tab)
await shot(browser, 'm08-profile-te-light', { url: '/profile', p: prefs() });
// Mobile — profile dark English
await shot(browser, 'm09-profile-en-dark', { url: '/profile', p: prefs({ language: 'en', theme: 'dark' }) });
// Mobile — article reading light
await shot(browser, 'm10-article-te-light', { url: ARTICLE, p: prefs() });
// Mobile — article dark English
await shot(browser, 'm11-article-en-dark', { url: ARTICLE, p: prefs({ language: 'en', theme: 'dark' }) });
// Mobile — breaking tab on home
await shot(browser, 'm12-breaking-te', { url: '/', p: prefs(), actions: async (page) => { await page.getByRole('tab', { name: 'బ్రేకింగ్' }).click(); await page.waitForTimeout(700); } });
// Mobile — PWA install panel
await shot(browser, 'm13-pwa-install-te', { url: '/profile', p: prefs(), actions: async (page) => { await page.getByRole('tab', { name: 'యాప్' }).click(); await page.waitForTimeout(500); } });
// Mobile — spot news
await shot(browser, 'm14-spot-news-te', { url: '/spot-news', p: prefs() });

// Desktop
await shot(browser, 'd01-home', { url: '/', width: 1440, height: 900, dsf: 1.5 });
await shot(browser, 'd02-category-politics', { url: '/category/politics', width: 1440, height: 900, dsf: 1.5 });
await shot(browser, 'd03-article', { url: ARTICLE, width: 1440, height: 900, dsf: 1.5 });
await shot(browser, 'd04-local', { url: '/local', width: 1440, height: 900, dsf: 1.5 });
await shot(browser, 'd05-epaper', { url: '/epaper', width: 1440, height: 900, dsf: 1.5 });
await shot(browser, 'd06-search', { url: '/search?q=news', width: 1440, height: 900, dsf: 1.5 });

// Admin
await shot(browser, 'a01-dashboard', { url: '/admin', width: 1440, height: 900, dsf: 1.5, admin: ADMIN });
await shot(browser, 'a02-editor-new', { url: '/admin/articles/new', width: 1440, height: 900, dsf: 1.5, admin: ADMIN });
await shot(browser, 'a03-editor-mobile-preview', {
  url: '/admin/articles/new', width: 1440, height: 900, dsf: 1.5, admin: ADMIN,
  actions: async (page) => { await page.locator('[data-mobile-preview]').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); },
});
await shot(browser, 'a04-settings-branding', {
  url: '/admin/settings', width: 1440, height: 900, dsf: 1.5, admin: ADMIN,
  actions: async (page) => { await page.getByRole('button', { name: 'బ్రాండింగ్' }).click(); await page.waitForTimeout(400); },
});

await browser.close();

const problems = checks.filter((c) => c.overflow.scrollWidth > c.overflow.innerWidth + 1 || c.brokenImages.length || c.pageErrors.length);
writeFileSync(join(DIR, 'checks.json'), JSON.stringify({ generated: new Date().toISOString(), checks }, null, 2));
console.log('\nshots:', checks.length, '| pages with issues:', problems.length);
for (const c of problems) {
  console.log('-', c.name, 'overflow', c.overflow.scrollWidth + '>' + c.overflow.innerWidth,
    'broken:', c.brokenImages.join(', ') || 'none', 'errors:', c.pageErrors.join(' | ') || 'none');
}
