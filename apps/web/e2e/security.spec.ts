import { expect, test } from '@playwright/test';

const PUBLICATION = process.env.E2E_BASE_URL ?? 'http://demo.localtest.me:3000';
const PLATFORM = process.env.E2E_PLATFORM_URL ?? 'http://platform.localtest.me:3000';

test.describe('console access boundaries', () => {
  test('a reader cannot open the newsroom console', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto(PUBLICATION + '/login');
    await page.getByLabel('ఇమెయిల్').fill('reader@demo.test');
    await page.getByLabel('పాస్‌వర్డ్').fill('Reader#2026');
    await page.getByRole('button', { name: 'సైన్ ఇన్' }).click();
    await expect(page).toHaveURL(/\/account/);
    await page.goto(PUBLICATION + '/admin');
    await expect(page).toHaveURL(/\/account$/);
  });

  test('a tenant admin cannot open the platform console', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto(PUBLICATION + '/login');
    await page.getByLabel('ఇమెయిల్').fill('admin@demo.test');
    await page.getByLabel('పాస్‌వర్డ్').fill('DemoAdmin#2026');
    await page.getByRole('button', { name: 'సైన్ ఇన్' }).click();
    await expect(page).toHaveURL(/\/admin/);
    await page.goto(PUBLICATION + '/superadmin');
    await expect(page).toHaveURL(/\/admin$/);
  });

  test('login ignores an external next target and returns to the role console', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto(PUBLICATION + '/login?next=' + encodeURIComponent('https://evil.example/steal'));
    await page.getByLabel('ఇమెయిల్').fill('admin@demo.test');
    await page.getByLabel('పాస్‌వర్డ్').fill('DemoAdmin#2026');
    await page.getByRole('button', { name: 'సైన్ ఇన్' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    expect(new URL(page.url()).hostname).toBe(new URL(PUBLICATION).hostname);
  });

  test('the API proxy strips spoofed internal and host override headers', async ({ request }) => {
    const res = await request.get(PUBLICATION + '/api/public/config', {
      headers: { 'x-forwarded-host': 'platform.localtest.me', 'x-tenant-slug': 'platform', 'x-platform-context': '1', 'x-internal-token': 'forged' },
    });
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { tenant?: { slug?: string } };
    expect(body.tenant?.slug).toBe('demo');
  });

  test('an expired or forged access cookie never renders the console shell', async ({ page }) => {
    await page.context().clearCookies();
    await page.context().addCookies([
      { name: 'tn_at', value: 'forged.token.value', url: PUBLICATION },
      { name: 'tn_csrf', value: 'forged-csrf', url: PUBLICATION },
    ]);
    await page.goto(PUBLICATION + '/admin');
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
  });

  test('the platform host serves the platform console and not tenant routes', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto(PLATFORM + '/superadmin');
    await expect(page).toHaveURL(/\/login/);
  });
});
