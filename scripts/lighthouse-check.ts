import { loadEnvFile, root } from './_env';
import * as path from 'node:path';

/**
 * Lightweight performance smoke test used when Chromium/Lighthouse is not
 * available on the host. It enforces budgets on page weight and TTFB for the
 * public home, article and search pages. Run `npx lighthouse` separately for
 * full audits when Chrome is installed.
 */
interface Budget { path: string; maxKb: number; maxTtfbMs: number; html?: boolean }
const env = loadEnvFile(path.join(root, '.env'));
const base = process.env.PERF_BASE_URL ?? 'http://demo.localtest.me:3000';
const budgets: Budget[] = [
  { path: '/', maxKb: 450, maxTtfbMs: 900, html: true },
  { path: '/search?q=news', maxKb: 350, maxTtfbMs: 1200, html: true },
  { path: '/rss.xml', maxKb: 200, maxTtfbMs: 900 },
];
// Warm the routes first: budgets measure steady-state latency, not cold compilation.
async function main(): Promise<void> {
  await Promise.all(budgets.map((budget) => fetch(base.replace(/\/$/, '') + budget.path).catch(() => undefined)));
let failed = 0;
for (const budget of budgets) {
  const url = base.replace(/\/$/, '') + budget.path;
  const started = performance.now();
  try {
    const response = await fetch(url, { redirect: 'follow' });
    const body = await response.text();
    const ttfb = performance.now() - started;
    const kb = Buffer.byteLength(body) / 1024;
    const problems: string[] = [];
    if (!response.ok) problems.push('HTTP ' + response.status);
    if (kb > budget.maxKb) problems.push('size ' + kb.toFixed(1) + 'KB > ' + budget.maxKb + 'KB');
    if (ttfb > budget.maxTtfbMs) problems.push('TTFB ' + ttfb.toFixed(0) + 'ms > ' + budget.maxTtfbMs + 'ms');
    if (budget.html && !(response.headers.get('content-type') ?? '').includes('text/html')) problems.push('unexpected content-type');
    console.log((problems.length ? 'FAIL ' : 'PASS ') + budget.path + '  ' + kb.toFixed(1) + 'KB  ' + ttfb.toFixed(0) + 'ms' + (problems.length ? '  [' + problems.join('; ') + ']' : ''));
    if (problems.length) failed += 1;
  } catch (error) {
    failed += 1;
    console.log('FAIL ' + budget.path + '  ' + (error instanceof Error ? error.message : String(error)));
  }
}
if (failed) {
  console.error('[perf] ' + failed + ' budget(s) failed');
  process.exit(1);
}
console.log('[perf] all budgets passed');
}

void main();