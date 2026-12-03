import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const dir = '../../docs/screenshots';
mkdirSync(dir, { recursive: true });
const shots = [
  ['home-desktop', 'http://demo.localtest.me:3000/', 1440, 900],
  ['home-mobile', 'http://demo.localtest.me:3000/', 390, 844],
  ['article', 'http://demo.localtest.me:3000/telugu-news/politics/digital-services-expand-in-local-languages-1005-ecd6b799-c7de-47b9-958b-9b5ab3a2a4f0', 1440, 900],
  ['epaper', 'http://demo.localtest.me:3000/epaper', 1440, 900],
  ['spot-news', 'http://demo.localtest.me:3000/spot-news', 1440, 900],
  ['login', 'http://demo.localtest.me:3000/login', 1440, 900],
];
const browser = await chromium.launch();
for (const [name, url, width, height] of shots) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: dir + '/' + name + '.png', fullPage: false });
  console.log('shot', name);
  await context.close();
}
const admin = [
  ['admin-dashboard', 'http://demo.localtest.me:3000/admin', 'admin@demo.test', 'DemoAdmin#2026'],
  ['admin-analytics', 'http://demo.localtest.me:3000/admin/analytics', 'admin@demo.test', 'DemoAdmin#2026'],
  ['admin-epaper', 'http://demo.localtest.me:3000/admin/epaper', 'admin@demo.test', 'DemoAdmin#2026'],
  ['superadmin-overview', 'http://platform.localtest.me:3000/superadmin', 'super@platform.local', 'SuperAdmin#2026'],
  ['superadmin-tenants', 'http://platform.localtest.me:3000/superadmin/tenants', 'super@platform.local', 'SuperAdmin#2026'],
];
for (const [name, url, email, password] of admin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const host = new URL(url).origin;
  await page.goto(host + '/login', { waitUntil: 'networkidle', timeout: 120000 });
  await page.getByLabel('ఇమెయిల్').fill(email);
  await page.getByLabel('పాస్‌వర్డ్').fill(password);
  await page.getByRole('button', { name: 'సైన్ ఇన్' }).click();
  await page.waitForURL(/\/(admin|superadmin)/, { timeout: 30000 });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: dir + '/' + name + '.png', fullPage: false });
  console.log('shot', name);
  await context.close();
}
await browser.close();
