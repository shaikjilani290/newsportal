import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.BASE ?? 'http://demo.localtest.me:3000';
const DIR = join(process.cwd(), '..', '..', 'docs', 'screenshots', 'review');
const TAG = process.env.SHOT_TAG ?? 'before';
mkdirSync(DIR, { recursive: true });

const browser = await chromium.launch();
for (const width of [1440, 1920]) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: width > 1600 ? 1 : 1.5 });
  const page = await context.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load', timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(DIR, `${TAG}-desktop-${width}.png`), fullPage: false });
  console.log('shot', `${TAG}-desktop-${width}.png`);
  await context.close();
}
await browser.close();
