import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const dir = '../../docs/screenshots';
mkdirSync(dir, { recursive: true });
const DEMO = 'http://demo.localtest.me:3000';
const PLATFORM = 'http://platform.localtest.me:3000';

const browser = await chromium.launch();

async function shot(context, name, url, wait = 1500) {
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(wait);
  await page.screenshot({ path: dir + '/' + name + '.png', fullPage: false });
  console.log('shot', name);
  await page.close();
}

// Public website (unchanged design).
let articlePath = null;
try {
  const res = await fetch(DEMO + '/api/public/articles?limit=1');
  if (res.ok) {
    const body = await res.json();
    const item = Array.isArray(body) ? body[0] : (body.items ?? [])[0];
    if (item?.slug) {
      const category = item.categorySlug ?? item.category?.slug ?? 'news';
      articlePath = '/telugu-news/' + category + '/' + item.slug;
    }
  }
} catch { /* public shots are best-effort */ }

const shots = [
  ['home-desktop', DEMO + '/', 1440, 900],
  ['home-mobile', DEMO + '/', 390, 844],
  ['epaper', DEMO + '/epaper', 1440, 900],
  ['spot-news', DEMO + '/spot-news', 1440, 900],
  ['login', DEMO + '/login', 1440, 900],
  ['spot-news-mobile', DEMO + '/spot-news', 390, 844],
  ['mobile-categories', DEMO + '/categories', 390, 844],
  ['mobile-local', DEMO + '/local', 390, 844],
  ['mobile-bookmarks', DEMO + '/bookmarks', 390, 844],
  ['mobile-profile', DEMO + '/profile', 390, 844],
];
if (articlePath) {
  shots.push(['article', DEMO + articlePath, 1440, 900]);
  shots.push(['article-mobile', DEMO + articlePath, 390, 844]);
}
for (const [name, url, width, height] of shots) {
  const context = await browser.newContext({ viewport: { width, height } });
  await shot(context, name, url);
  await context.close();
}

async function login(context, origin, email, password) {
  const page = await context.newPage();
  await page.goto(origin + '/login', { waitUntil: 'networkidle', timeout: 120000 });
  await page.getByLabel('ఇమెయిల్').fill(email);
  await page.getByLabel('పాస్‌వర్డ్').fill(password);
  await page.getByRole('button', { name: 'సైన్ ఇన్' }).click();
  await page.waitForURL(/\/(admin|superadmin)/, { timeout: 30000 });
  return page;
}

// Tenant dashboard: English default, then Telugu switched from the header.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const loginPage = await login(context, DEMO, 'admin@demo.test', 'DemoAdmin#2026');
  await loginPage.close();
  await shot(context, 'admin-dashboard', DEMO + '/admin', 1800);
  await shot(context, 'admin-articles', DEMO + '/admin/articles', 1800);
  await shot(context, 'admin-analytics', DEMO + '/admin/analytics', 1800);
  await shot(context, 'admin-epaper', DEMO + '/admin/epaper', 1800);
  await shot(context, 'admin-settings-domains', DEMO + '/admin/settings', 1800);

  const page = await context.newPage();
  await page.goto(DEMO + '/admin', { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.locator('[data-testid="dashboard-language-switcher"]:visible').first().selectOption('te');
  await page.waitForTimeout(1800);
  await page.screenshot({ path: dir + '/admin-dashboard-telugu.png', fullPage: false });
  console.log('shot admin-dashboard-telugu');
  await page.goto(DEMO + '/admin/analytics', { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: dir + '/admin-analytics-telugu.png', fullPage: false });
  console.log('shot admin-analytics-telugu');
  // Restore the English default for later runs.
  await page.goto(DEMO + '/admin', { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(800);
  await page.locator('[data-testid="dashboard-language-switcher"]:visible').first().selectOption('en');
  await page.waitForTimeout(1200);
  await context.close();
}

// Super Admin dashboard in English.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const loginPage = await login(context, PLATFORM, 'super@platform.local', 'SuperAdmin#2026');
  await loginPage.close();
  const pages = [
    ['superadmin-overview', '/superadmin'],
    ['superadmin-onboarding', '/superadmin/onboarding'],
    ['superadmin-tenants', '/superadmin/tenants'],
    ['superadmin-domains', '/superadmin/domains'],
    ['superadmin-ssl', '/superadmin/ssl'],
    ['superadmin-plans', '/superadmin/plans'],
    ['superadmin-subscriptions', '/superadmin/subscriptions'],
    ['superadmin-invoices', '/superadmin/invoices'],
    ['superadmin-payments', '/superadmin/payments'],
    ['superadmin-revenue', '/superadmin/revenue'],
    ['superadmin-hosting', '/superadmin/hosting'],
    ['superadmin-users', '/superadmin/users'],
    ['superadmin-notifications', '/superadmin/notifications'],
    ['superadmin-settings', '/superadmin/settings'],
    ['superadmin-jobs', '/superadmin/jobs'],
    ['superadmin-audit', '/superadmin/audit'],
    ['superadmin-analytics', '/superadmin/analytics'],
    ['superadmin-system', '/superadmin/system'],
  ];
  for (const [name, path] of pages) await shot(context, name, PLATFORM + path, 1600);
  await context.close();
}

await browser.close();
