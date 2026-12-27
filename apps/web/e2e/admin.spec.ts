import { expect, test } from '@playwright/test';

const PLATFORM = process.env.E2E_PLATFORM_URL ?? 'http://platform.localtest.me:3000';

async function signIn(page: import('@playwright/test').Page, email: string, password: string) {
  await page.getByLabel('ఇమెయిల్').fill(email);
  await page.getByLabel('పాస్‌వర్డ్').fill(password);
  await page.getByRole('button', { name: 'సైన్ ఇన్' }).click();
}

test.describe('newsroom console', () => {
  test('staff dashboard defaults to English and switches completely to Telugu with a persistent preference', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await signIn(page, 'admin@demo.test', 'DemoAdmin#2026');
    await expect(page).toHaveURL(/\/admin/);

    // New/default dashboard is English, independent of the Telugu public website.
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Articles' })).toBeVisible();
    await expect(page.locator('[data-testid="dashboard-language-switcher"]:visible').first()).toBeVisible();

    // Switch to Telugu: navigation, headings and pages are translated.
    await page.locator('[data-testid="dashboard-language-switcher"]:visible').first().selectOption('te');
    await expect(page.getByRole('link', { name: 'డాష్‌బోర్డ్' })).toBeVisible();
    await expect(page.locator('body')).toContainText('డాష్‌బోర్డ్');

    // The preference survives a full reload.
    await page.reload();
    await expect(page.getByRole('link', { name: 'డాష్‌బోర్డ్' })).toBeVisible();

    await page.goto('/admin/analytics');
    await expect(page.locator('body')).toContainText('విశ్లేషణలు');
    await expect(page.getByRole('img', { name: /రోజువారీ వ్యూలు/ })).toBeVisible();

    await page.goto('/admin/epaper');
    await expect(page.locator('body')).toContainText('ఈ-పేపర్');
    const clipLink = page.getByRole('link', { name: 'క్లిప్పింగ్' }).first();
    if (await clipLink.count()) {
      await clipLink.click();
      await expect(page.locator('body')).toContainText('క్లిప్పింగ్ టూల్');
    }

    // The preference survives logout and a fresh login.
    await page.goto('/admin');
    await page.getByRole('button', { name: 'లాగ్ అవుట్' }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await signIn(page, 'admin@demo.test', 'DemoAdmin#2026');
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole('link', { name: 'డాష్‌బోర్డ్' })).toBeVisible();

    // Switch back to English and verify the interface translates back.
    await page.locator('[data-testid="dashboard-language-switcher"]:visible').first().selectOption('en');
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Analytics' })).toBeVisible();
    await page.goto('/admin/articles');
    await expect(page.locator('body')).not.toContainText('వార్తలు');
  });

  test('an anonymous visitor is redirected away from the console', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/admin/articles');
    await expect(page).toHaveURL(/\/login/);
  });

  test('platform owner signs in and sees the English Super Admin dashboard', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto(PLATFORM + '/login');
    await signIn(page, 'super@platform.local', 'SuperAdmin#2026');
    await expect(page).toHaveURL(/\/superadmin/);
    await expect(page.locator('body')).toContainText('Platform overview');
    await expect(page.getByRole('link', { name: 'Onboarding', exact: true })).toBeVisible();

    for (const [path, text] of [
      ['/superadmin/tenants', 'Tenants'],
      ['/superadmin/domains', 'Domain management'],
      ['/superadmin/ssl', 'SSL certificate management'],
      ['/superadmin/plans', 'Plans & coupons'],
      ['/superadmin/subscriptions', 'Subscriptions'],
      ['/superadmin/invoices', 'Invoices'],
      ['/superadmin/payments', 'Payment history'],
      ['/superadmin/revenue', 'Revenue report'],
      ['/superadmin/hosting', 'Hosting & storage'],
      ['/superadmin/users', 'User management'],
      ['/superadmin/notifications', 'Notifications'],
      ['/superadmin/settings', 'Platform settings'],
      ['/superadmin/audit', 'Audit log'],
      ['/superadmin/onboarding', 'Tenant onboarding'],
      ['/superadmin/analytics', 'Platform analytics'],
    ] as const) {
      await page.goto(PLATFORM + path);
      await expect(page.locator('body')).toContainText(text);
    }

    await page.goto(PLATFORM + '/superadmin/tenants');
    await expect(page.locator('body')).toContainText('/demo');
    // The platform console never uses the tenant dashboard language.
    await expect(page.locator('body')).not.toContainText('డాష్‌బోర్డ్');
    await expect(page.getByTestId('dashboard-language-switcher')).toHaveCount(0);
  });
});
