import { defineConfig, devices } from '@playwright/test';

// Serial by default: the local machine runs MySQL + API + web + worker + PHP
// gateway in parallel with the tests, and concurrent browser projects were
// starving the dev server (login redirects and article loads timed out).
// Opt into parallelism explicitly with E2E_WORKERS=N.
const workers = Number(process.env.E2E_WORKERS ?? 1);
const baseURL = process.env.E2E_BASE_URL ?? 'http://demo.localtest.me:3000';
// Loopback (localhost) is a secure context in Chromium, so the mobile project
// talks to the same publication through http://localhost:3000 while the API/web
// servers map loopback to the demo tenant via DEV_DEFAULT_TENANT.
const mobileBaseURL = process.env.E2E_MOBILE_BASE_URL ?? 'http://localhost:3000';
const apiPort = process.env.API_PORT ?? '4000';
const serverEnv = {
  ...Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
  DEV_DEFAULT_TENANT: process.env.DEV_DEFAULT_TENANT ?? 'demo',
};

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers,
  retries: 0,
  reporter: [['list']],
  // Readiness gate: fail fast with a clear message when the app is down
  // instead of letting every test time out individually.
  globalSetup: './e2e/global-setup',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile\.spec\.ts/ },
    {
      name: 'mobile-chromium',
      use: {
        ...devices['Pixel 7'],
        baseURL: mobileBaseURL,
      },
      testMatch: /(reader|mobile)\.spec\.ts/,
    },
  ],
  // Prefer already-running services (pnpm dev); otherwise start the
  // production server (`next start`) so tests run against a production build,
  // which is both faster and closer to deployment.
  webServer: [
    {
      command: 'pnpm start',
      url: 'http://127.0.0.1:3000',
      reuseExistingServer: true,
      timeout: 180_000,
      cwd: __dirname,
      env: serverEnv,
    },
    {
      command: 'pnpm --filter @news/api start:prod',
      url: `http://127.0.0.1:${apiPort}/health`,
      reuseExistingServer: true,
      timeout: 180_000,
      env: serverEnv,
    },
  ],
});
