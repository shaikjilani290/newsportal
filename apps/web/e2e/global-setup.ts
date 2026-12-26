import type { FullConfig } from '@playwright/test';

/**
 * Fail fast (with a clear message) when the app is not ready, instead of
 * letting every test time out against a half-booted server.
 */
async function probe(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'no attempt';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
      if (response.status < 500) return;
      lastError = 'HTTP ' + response.status;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(
    'E2E readiness check failed for ' + url + ' after ' + timeoutMs + 'ms: ' + lastError + '.\n' +
    'Start the stack first (pnpm dev, or pnpm build && pnpm --filter @news/web start for the production server).',
  );
}

export default async function globalSetup(_config: FullConfig) {
  const base = process.env.E2E_BASE_URL ?? 'http://demo.localtest.me:3000';
  await probe(base + '/', 60_000);
  await probe(base + '/api/public/config', 30_000);
}
