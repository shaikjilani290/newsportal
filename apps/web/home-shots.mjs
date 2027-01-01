import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE ?? 'http://demo.localtest.me:3000';
const DIR = fileURLToPath(new URL('../../docs/screenshots/review', import.meta.url));
const TAG = process.env.SHOT_TAG ?? 'before';
const LANG = process.env.SHOT_LANG ?? 'te';
mkdirSync(DIR, { recursive: true });

const browser = await chromium.launch();
for (const width of [1440, 1920]) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: width > 1600 ? 1 : 1.5 });
  const page = await context.newPage();
  if (LANG !== 'te') {
    await page.addInitScript((lang) => {
      try {
        const key = 'tn:demo:prefs';
        const current = JSON.parse(window.localStorage.getItem(key) || '{}');
        window.localStorage.setItem(key, JSON.stringify({
          language: lang, theme: 'light', viewMode: 'short',
          state: '', district: '', area: '', categories: [],
          breakingAlerts: false, dailyDigest: false, epaperAlerts: false,
          ...current, language: lang,
        }));
      } catch {}
    }, LANG);
  }
  await page.goto(BASE + '/', { waitUntil: 'load', timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  const suffix = LANG === 'te' ? '' : '-' + LANG;
  await page.screenshot({ path: join(DIR, `${TAG}-desktop-${width}${suffix}.png`), fullPage: false });
  console.log('shot', `${TAG}-desktop-${width}${suffix}.png`);
  await context.close();
}
await browser.close();
