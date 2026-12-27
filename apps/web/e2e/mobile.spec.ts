import { expect, test } from '@playwright/test';

test.describe('mobile spot-news experience', () => {
  test('home shows the swipe deck, bottom navigation, tabs and view toggle', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-mobile-home]')).toBeVisible();
    await expect(page.locator('[data-mobile-header]')).toBeVisible();
    const nav = page.locator('[data-mobile-nav]');
    await expect(nav).toBeVisible();
    await expect(nav.getByRole('link')).toHaveCount(5);

    const deck = page.locator('[data-mobile-feed="short"]');
    await expect(deck).toBeVisible();
    const cards = deck.locator('[data-mobile-card]');
    await expect(cards.first()).toBeVisible({ timeout: 20_000 });
    expect(await cards.count()).toBeGreaterThan(1);

    // First card exposes summary + actions and the deck counter starts at 1 / N.
    await expect(cards.first()).toHaveAttribute('data-article-id', /.+/);
    await expect(cards.first().locator('.m-card-title')).not.toBeEmpty();
    await expect(cards.first().getByRole('button', { name: /Save story|Remove bookmark/ })).toBeVisible();
    await expect(cards.first().getByRole('button', { name: 'Share story' })).toBeVisible();
    await expect(cards.first().getByRole('button', { name: 'Listen to story' })).toBeVisible();
    const counter = page.locator('.m-deck-count');
    await expect(counter).toHaveText(/^1 \/ \d+$/);

    // The shell measurement variables are populated for the fixed-height deck.
    const metrics = await page.evaluate(() => ({
      top: getComputedStyle(document.documentElement).getPropertyValue('--m-top').trim(),
      bottom: getComputedStyle(document.documentElement).getPropertyValue('--m-bottom').trim(),
      scheme: document.documentElement.dataset.tnScheme,
    }));
    expect(Number.parseInt(metrics.top, 10)).toBeGreaterThan(20);
    expect(Number.parseInt(metrics.bottom, 10)).toBeGreaterThan(20);
    expect(['light', 'dark']).toContain(metrics.scheme);

    // Next-story control advances the deck.
    await page.getByRole('button', { name: 'తర్వాతి వార్త', exact: true }).click();
    await expect(counter).toHaveText(/^2 \/ \d+$/);

    // Tabs switch the feed mode.
    await page.getByRole('tab', { name: 'తాజా' }).click();
    await expect(page.getByRole('tab', { name: 'తాజా' })).toHaveAttribute('aria-selected', 'true');
    await expect(cards.first()).toBeVisible({ timeout: 20_000 });

    // Swipe <-> list layout toggle.
    await page.getByRole('button', { name: 'జాబితా వీక్షణ' }).click();
    const list = page.locator('[data-mobile-feed="list"]');
    await expect(list).toBeVisible();
    await expect(list.locator('[data-mobile-card]').first()).toBeVisible();
    await page.getByRole('button', { name: 'స్వైప్ వీక్షణ' }).click();
    await expect(page.locator('[data-mobile-feed="short"]')).toBeVisible();

    // Language toggle flips the UI strings to English.
    await page.getByRole('button', { name: 'భాష మార్చండి' }).click();
    await expect(page.getByRole('tab', { name: 'For you' })).toBeVisible();
    await page.getByRole('button', { name: 'Switch language' }).click();
    await expect(page.getByRole('tab', { name: 'మీ కోసం' })).toBeVisible();
  });

  test('section and local feeds filter through the mobile API', async ({ page }) => {
    await page.goto('/categories');
    await expect(page.locator('[data-mobile-section]')).toBeVisible();
    await expect(page.locator('[data-mobile-section] [data-article-id]').first()).toBeVisible({ timeout: 20_000 });
    const allCount = await page.locator('[data-mobile-section] [data-article-id]').count();

    const categoryChip = page.locator('[data-mobile-section] [role="group"]').first().getByRole('button').nth(1);
    const categoryName = (await categoryChip.textContent())?.trim() ?? '';
    const responsePromise = page.waitForResponse((response) => response.url().includes('/api/public/mobile-feed?') && response.url().includes('categories='));
    await categoryChip.click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    const payload = (await response.json()) as { items: Array<{ category: { nameTe: string; nameEn: string } | null }> };
    for (const item of payload.items) {
      const names = [item.category?.nameTe ?? '', item.category?.nameEn ?? ''];
      expect(names).toContain(categoryName);
    }
    await expect(page.locator('[data-mobile-section]')).toContainText('వార్తలు');
    expect(allCount).toBeGreaterThan(0);

    await page.goto('/local');
    await expect(page.locator('[data-mobile-local]')).toBeVisible();
    await expect(page.locator('[data-mobile-local]')).toContainText('రాష్ట్రం');
    const districtChip = page.locator('[data-mobile-local] [role="group"][aria-label="జిల్లా"]').getByRole('button').nth(1);
    if (await districtChip.count()) {
      const districtName = (await districtChip.textContent())?.trim() ?? '';
      const districtResponse = page.waitForResponse((response) => response.url().includes('/api/public/mobile-feed?') && response.url().includes('district='));
      await districtChip.click();
      expect((await districtResponse).status()).toBe(200);
      await expect(page.locator('[data-mobile-local]')).toContainText(districtName);
      await expect(page.locator('[data-mobile-local]')).toContainText(/వార్తలు లేవు|వార్తలు/);
      await expect(page.locator('[data-mobile-local]')).not.toContainText('లోడ్ అవుతోంది');
    } else {
      await expect(page.locator('[data-mobile-local]')).toContainText(/వార్తలు లేవు|వార్తలు/);
    }
  });

  test('article tools save a story locally and the bookmarks page manages it', async ({ page }) => {
    await page.goto('/');
    const cardLink = page.locator('[data-mobile-feed] [data-mobile-card] a[href*="/telugu-news/"]').first();
    await expect(cardLink).toBeVisible({ timeout: 20_000 });
    const href = await cardLink.getAttribute('href');
    expect(href).toBeTruthy();

    await page.goto(href as string);
    const tools = page.locator('[data-article-tools]');
    await expect(tools).toBeVisible();
    await tools.getByRole('button', { name: 'సేవ్', exact: true }).click();
    await expect(tools.getByRole('button', { name: 'సేవ్ అయింది' })).toBeVisible();
    const stored = await page.evaluate(() => JSON.parse(window.localStorage.getItem('tn:demo:bookmarks') ?? '[]') as Array<{ id: string }>);
    expect(stored).toHaveLength(1);

    await page.goto('/bookmarks');
    await expect(page.locator('[data-mobile-bookmarks]')).toBeVisible();
    const rows = page.locator('[data-mobile-bookmarks] [data-bookmark-id]');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toBeVisible();

    await page.reload();
    await expect(page.locator('[data-mobile-bookmarks] [data-bookmark-id]')).toHaveCount(1);

    await page.locator('[data-mobile-bookmarks] [data-bookmark-id]').first().getByRole('button', { name: 'తొలగించు' }).click();
    await expect(page.locator('[data-mobile-bookmarks]')).toContainText('ఇంకా బుక్‌మార్క్‌లు లేవు');
    const after = await page.evaluate(() => JSON.parse(window.localStorage.getItem('tn:demo:bookmarks') ?? '[]') as unknown[]);
    expect(after).toHaveLength(0);
  });

  test('profile persists language, theme and view preferences; install panel renders', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.locator('[data-mobile-profile]')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'ప్రొఫైల్ & సెట్టింగ్స్' })).toBeVisible();

    await page.getByRole('button', { name: 'English', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Profile & settings' })).toBeVisible();
    await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Dark' }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.tnScheme)).toBe('dark');

    const prefs = await page.evaluate(() => JSON.parse(window.localStorage.getItem('tn:demo:prefs') ?? '{}') as { language: string; theme: string; viewMode: string });
    expect(prefs.language).toBe('en');
    expect(prefs.theme).toBe('dark');
    expect(prefs.viewMode).toBe('short');

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Profile & settings' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.tnScheme)).toBe('dark');

    await page.getByRole('tab', { name: 'App' }).click();
    await expect(page.getByText('Install as an app')).toBeVisible();
    await expect(page.locator('[data-install-button]')).toBeVisible();

    await page.getByRole('tab', { name: 'Account' }).click();
    await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
    // Keep Arabic digits out of assertions: the form is the real contract.
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  });

  test('signed-in reader syncs preferences and server bookmarks from the phone UI', async ({ page }) => {
    await page.goto('/profile');
    await page.getByRole('tab', { name: 'ఖాతా' }).click();
    await page.getByLabel('ఇమెయిల్').fill('reader@demo.test');
    await page.getByLabel('పాస్‌వర్డ్').fill('Reader#2026');
    const loginPromise = page.waitForResponse((response) => response.url().includes('/api/auth/login') && response.status() === 201);
    await page.locator('form').getByRole('button', { name: 'సైన్ ఇన్' }).click();
    await loginPromise;
    const account = page.locator('[data-mobile-account]');
    await expect(account).toBeVisible({ timeout: 15_000 });
    await expect(account).toContainText('reader@demo.test');

    // Start from a clean server-side bookmark set so repeated runs are deterministic.
    const cookieHeader = await page.evaluate(() => document.cookie);
    const csrfCookie = cookieHeader.split('; ').find((cookie) => cookie.startsWith('tn_csrf='));
    const csrf = csrfCookie ? decodeURIComponent(csrfCookie.split('=').slice(1).join('=')) : '';
    const existingBookmarks = await page.request.get('/api/reader/bookmarks');
    if (existingBookmarks.ok()) {
      for (const row of (await existingBookmarks.json()) as Array<{ articleId?: string; id?: string }>) {
        const existingId = row.articleId ?? row.id;
        if (existingId) await page.request.post('/api/reader/bookmarks/' + existingId, { headers: { 'x-csrf-token': csrf } });
      }
    }

    // Language change PATCHes the reader's mobile preferences after debounce.
    await page.getByRole('tab', { name: 'ఫీడ్' }).click();
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await expect.poll(async () => {
      const response = await page.request.get('/api/reader/preferences');
      if (response.status() !== 200) return '';
      const json = (await response.json()) as { preferences: { mobile?: { language?: string } } };
      return json.preferences.mobile?.language ?? '';
    }, { timeout: 15_000 }).toBe('en');

    // Save a story from the home feed and verify it lands on the server + bookmarks page.
    await page.goto('/');
    const card = page.locator('[data-mobile-feed="short"] [data-mobile-card]').first();
    await expect(card).toBeVisible({ timeout: 20_000 });
    const articleId = await card.getAttribute('data-article-id');
    expect(articleId).toBeTruthy();
    const bookmarkPromise = page.waitForResponse((response) => response.url().includes('/api/reader/bookmarks/' + articleId) && response.request().method() === 'POST');
    await card.getByRole('button', { name: 'Save story' }).click();
    const bookmarkResponse = await bookmarkPromise;
    expect(bookmarkResponse.status()).toBe(201);
    expect((await bookmarkResponse.json() as { bookmarked: boolean }).bookmarked).toBe(true);

    await page.goto('/bookmarks');
    const row = page.locator('[data-mobile-bookmarks] [data-bookmark-id="' + articleId + '"]');
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row).toContainText(/ఖాతాలో|Account/);

    // Remove it again from the account so repeated runs stay clean.
    const removePromise = page.waitForResponse((response) => response.url().includes('/api/reader/bookmarks/' + articleId) && response.request().method() === 'POST');
    await row.getByRole('button', { name: /తొలగించు|Remove bookmark/ }).click();
    await removePromise;
    await expect(page.locator('[data-mobile-bookmarks] [data-bookmark-id="' + articleId + '"]')).toHaveCount(0);

    // Restore the reader's language preference and sign out.
    await page.goto('/profile');
    await page.getByRole('tab', { name: 'Feed' }).click();
    await page.getByRole('button', { name: 'తెలుగు', exact: true }).click();
    await expect.poll(async () => {
      const response = await page.request.get('/api/reader/preferences');
      if (response.status() !== 200) return '';
      const json = (await response.json()) as { preferences: { mobile?: { language?: string } } };
      return json.preferences.mobile?.language ?? '';
    }, { timeout: 15_000 }).toBe('te');
    await page.getByRole('tab', { name: 'ఖాతా' }).click();
    await page.getByRole('button', { name: 'నిష్క్రమించండి' }).click();
    await expect(page.getByRole('tab', { name: 'కొత్త ఖాతా' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'లాగిన్' })).toBeVisible();
    const reset = await page.request.get('/api/reader/preferences');
    expect(reset.status()).toBe(401);
  });

  test('manifest, tenant icon and service worker enable an offline shell', async ({ page, request, context }) => {
    const manifestResponse = await request.get('/manifest.webmanifest');
    expect(manifestResponse.status()).toBe(200);
    const manifest = (await manifestResponse.json()) as {
      name: string; short_name: string; start_url: string; display: string; theme_color: string;
      icons: Array<{ src: string; sizes: string; purpose?: string }>; shortcuts: Array<{ url: string }>;
    };
    expect(manifest.start_url).toBe('/?source=pwa');
    expect(manifest.display).toBe('standalone');
    expect(manifest.name.length).toBeGreaterThan(3);
    expect(manifest.short_name.length).toBeGreaterThan(1);
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(4);
    expect(manifest.icons.some((icon) => icon.src.startsWith('/api/public/pwa-icon/192'))).toBe(true);
    expect(manifest.icons.some((icon) => icon.src.startsWith('/api/public/pwa-icon/512') && icon.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
    expect(manifest.shortcuts.map((item) => item.url)).toContain('/profile');

    const icon = await request.get('/api/public/pwa-icon/192');
    expect(icon.status()).toBe(200);
    expect(icon.headers()['content-type']).toContain('image/png');
    expect((await icon.body()).subarray(0, 4).toString('hex')).toBe('89504e47');

    const sw = await request.get('/sw.js?tenant=demo');
    expect(sw.status()).toBe(200);
    const swText = await sw.text();
    expect(swText).toContain('tn-v2-');
    expect(swText).toContain('SKIP_WAITING');
    expect(swText).toContain("addEventListener('push'");
    expect(swText).toContain('notificationclick');

    await page.goto('/');
    await expect(page.locator('[data-mobile-home]')).toBeVisible();
    expect(await page.evaluate(() => window.isSecureContext)).toBe(true);

    const registration = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return { scope: reg.scope, state: reg.active?.state ?? null };
    });
    expect(registration.scope).toMatch(/\/$/);
    await expect.poll(async () => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state ?? null)).toBe('activated');
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

    // The SW caches public navigations it controls; visit home once more while
    // online so both `/` and the precached `/offline` shell are available.
    await page.goto('/');
    await expect(page.locator('[data-mobile-home]')).toBeVisible();

    const cacheInfo = await page.evaluate(async () => {
      const keys = await caches.keys();
      const tenantKey = keys.find((key) => key.startsWith('tn-v2-demo-'));
      if (!tenantKey) return { keys, tenantKey: null, offline: false, home: false };
      const cache = await caches.open(tenantKey);
      return {
        keys,
        tenantKey,
        offline: Boolean(await cache.match('/offline')),
        home: Boolean(await cache.match('/')),
      };
    });
    expect(cacheInfo.tenantKey).toBeTruthy();
    expect(cacheInfo.home).toBe(true);

    await context.setOffline(true);
    try {
      await page.goto('/');
      await expect(page.locator('[data-mobile-home]')).toBeVisible();
      await page.goto('/offline');
      await expect(page.locator('[data-mobile-offline]')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'మీరు ఆఫ్‌లైన్‌లో ఉన్నారు' })).toBeVisible();
      await page.goto('/categories');
      await expect(page.locator('[data-mobile-offline]')).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  });

  test('spot news shows the live short updates with the new card layout', async ({ page }) => {
    await page.goto('/spot-news');
    await expect(page.locator('[data-spot-news]')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'స్పాట్ న్యూస్', level: 1 })).toBeVisible();
    const items = page.locator('[data-spot-item]');
    await expect(items.first()).toBeVisible({ timeout: 15_000 });
    expect(await items.count()).toBeGreaterThan(0);
    await expect(items.first()).toContainText(/బ్రేకింగ్|అప్‌డేట్/);
  });
});
