import { expect, test } from '@playwright/test';

test.describe('newsroom console', () => {
  test('staff signs in and reaches analytics and e-paper tools', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('ఇమెయిల్').fill('admin@demo.test');
    await page.getByLabel('పాస్‌వర్డ్').fill('DemoAdmin#2026');
    await page.getByRole('button', { name: 'సైన్ ఇన్' }).click();
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.locator('body')).toContainText('డాష్‌బోర్డ్');
    await page.goto('/admin/analytics');
    await expect(page.locator('body')).toContainText('విశ్లేషణలు');
    await expect(page.getByRole('img', { name: 'రోజువారీ వ్యూలు' })).toBeVisible();
    await page.goto('/admin/epaper');
    await expect(page.locator('body')).toContainText('ఈ-పేపర్');
    const clipLink = page.getByRole('link', { name: 'క్లిప్పింగ్' }).first();
    if (await clipLink.count()) {
      await clipLink.click();
      await expect(page.locator('body')).toContainText('క్లిప్పింగ్ టూల్');
    }
  });

  test('an anonymous visitor is redirected away from the console', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/admin/articles');
    await expect(page).toHaveURL(/\/login/);
  });

  test('platform owner signs in and sees cross-tenant analytics', async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('http://platform.localtest.me:3000/login');
    await page.getByLabel('ఇమెయిల్').fill('super@platform.local');
    await page.getByLabel('పాస్‌వర్డ్').fill('SuperAdmin#2026');
    await page.getByRole('button', { name: 'సైన్ ఇన్' }).click();
    await expect(page).toHaveURL(/\/superadmin/);
    await page.goto('http://platform.localtest.me:3000/superadmin/analytics');
    await expect(page.locator('body')).toContainText('ప్లాట్‌ఫారమ్');
    await page.goto('http://platform.localtest.me:3000/superadmin/tenants');
    await expect(page.locator('body')).toContainText('డెమో వార్త');
  });
});