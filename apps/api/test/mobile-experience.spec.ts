import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { SuperAgentTest } from 'supertest';
import { AppModule } from '../src/app.module';
import { PushSubscription, SpotNews } from '../src/database/entities';

const TENANT_HOST = 'demo.localtest.me';
const API = '/api';
const DEFAULT_MOBILE_PREFS = {
  language: 'te', theme: 'light', viewMode: 'short', state: '', district: '', area: '',
  categories: [], breakingAlerts: false, dailyDigest: false, epaperAlerts: false,
};

describe('Mobile experience + advanced PWA API', () => {
  let app: INestApplication;
  let admin: SuperAgentTest;
  let reader: SuperAgentTest;
  let adminCsrf = '';
  let readerCsrf = '';
  let readerId = '';
  const createdSubscriptions: string[] = [];
  const createdSpotIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.use(cookieParser());
    app.use(json({ limit: '2mb' }));
    app.use(urlencoded({ extended: true }));
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidUnknownValues: false }));
    await app.init();

    admin = request.agent(app.getHttpServer()) as unknown as SuperAgentTest;
    const adminLogin = await admin.post(API + '/auth/login').set('Host', TENANT_HOST).send({ email: 'admin@demo.test', password: 'DemoAdmin#2026' }).expect(201);
    adminCsrf = adminLogin.body.csrfToken;

    reader = request.agent(app.getHttpServer()) as unknown as SuperAgentTest;
    const readerLogin = await reader.post(API + '/auth/login').set('Host', TENANT_HOST).send({ email: 'reader@demo.test', password: 'Reader#2026' }).expect(201);
    readerCsrf = readerLogin.body.csrfToken;
    readerId = readerLogin.body.user.id;
  });

  afterAll(async () => {
    const subs = app.get(getRepositoryToken(PushSubscription));
    for (const endpointHash of createdSubscriptions) await subs.delete({ endpointHash });
    const spots = app.get(getRepositoryToken(SpotNews));
    for (const id of createdSpotIds) await spots.delete({ id });
    await app.close();
  });

  describe('mobile feed', () => {
    it('returns swipe-ready cards with short summary, mobile cover and district metadata', async () => {
      const response = await request(app.getHttpServer()).get(API + '/public/mobile-feed?mode=for-you&pageSize=5').set('Host', TENANT_HOST).expect(200);
      expect(response.body.mode).toBe('for-you');
      expect(response.body.page).toBe(1);
      expect(response.body.pageSize).toBe(5);
      expect(response.body.items.length).toBeGreaterThan(0);
      expect(response.body.totalPages).toBeGreaterThanOrEqual(1);
      const item = response.body.items[0];
      expect(typeof item.id).toBe('string');
      expect(typeof item.titleTe).toBe('string');
      expect(typeof item.url).toBe('string');
      expect(item.category).toBeTruthy();
      expect(item.category).toHaveProperty('slug');
      expect(item).toHaveProperty('shortSummaryTe');
      expect(item).toHaveProperty('mobileImageUrl');
      expect(item).toHaveProperty('district');
      expect(Array.isArray(item.url)).toBe(false);
    });

    it('filters by category, breaking mode and clamps the page size', async () => {
      const all = await request(app.getHttpServer()).get(API + '/public/mobile-feed?mode=latest&pageSize=20').set('Host', TENANT_HOST).expect(200);
      const slug = all.body.items[0].category.slug as string;
      const filtered = await request(app.getHttpServer()).get(API + '/public/mobile-feed?mode=latest&pageSize=50&categories=' + encodeURIComponent(slug)).set('Host', TENANT_HOST).expect(200);
      expect(filtered.body.pageSize).toBe(20);
      expect(filtered.body.items.length).toBeGreaterThan(0);
      expect((filtered.body.items as Array<{ category: { slug: string } }>).every((item) => item.category.slug === slug)).toBe(true);

      const breaking = await request(app.getHttpServer()).get(API + '/public/mobile-feed?mode=breaking&pageSize=20').set('Host', TENANT_HOST).expect(200);
      expect((breaking.body.items as Array<{ isBreaking: boolean }>).every((item) => item.isBreaking === true)).toBe(true);

      const unknownMode = await request(app.getHttpServer()).get(API + '/public/mobile-feed?mode=weird').set('Host', TENANT_HOST).expect(200);
      expect(unknownMode.body.mode).toBe('for-you');
    });

    it('ranks breaking stories first in for-you mode', async () => {
      const response = await request(app.getHttpServer()).get(API + '/public/mobile-feed?mode=for-you&pageSize=20').set('Host', TENANT_HOST).expect(200);
      const items = response.body.items as Array<{ isBreaking: boolean }>;
      const firstNonBreaking = items.findIndex((item) => !item.isBreaking);
      if (firstNonBreaking >= 0) {
        expect(items.slice(firstNonBreaking).every((item) => !item.isBreaking)).toBe(true);
      }
    });
  });

  describe('spot news', () => {
    it('returns display-ready spot items and publishes short updates with image/category/district', async () => {
      const before = await request(app.getHttpServer()).get(API + '/public/spot-news').set('Host', TENANT_HOST).expect(200);
      expect(Array.isArray(before.body.items)).toBe(true);
      if (before.body.items.length) {
        const item = before.body.items[0];
        expect(typeof item.headlineTe).toBe('string');
        expect(item).toHaveProperty('summaryTe');
        expect(item).toHaveProperty('category');
        expect(item).toHaveProperty('isBreaking');
      }

      const config = await request(app.getHttpServer()).get(API + '/public/config').set('Host', TENANT_HOST).expect(200);
      const categoryId = config.body.categories[0]?.id;
      expect(categoryId).toBeTruthy();
      const districtId = config.body.districts?.[0]?.id ?? null;

      const unique = 'టెస్ట్ స్పాట్ అప్‌డేట్ ' + Date.now();
      const created = await admin.post(API + '/admin/spot-news').set('Host', TENANT_HOST).set('x-csrf-token', adminCsrf)
        .send({
          headlineTe: unique,
          summaryTe: 'స్థానికంగా జరిగిన ఒక ముఖ్యమైన సంఘటన గురించి ఈ క్షణిక అప్‌డేట్ తెలియజేస్తుంది.',
          categoryId, districtId, credit: 'టెస్ట్ డెస్క్', isBreaking: true, publishNow: true,
        })
        .expect(201);
      createdSpotIds.push(created.body.id);

      const after = await request(app.getHttpServer()).get(API + '/public/spot-news').set('Host', TENANT_HOST).expect(200);
      const found = (after.body.items as Array<Record<string, unknown>>).find((item) => item.id === created.body.id);
      expect(found).toBeTruthy();
      expect(found?.headlineTe).toBe(unique);
      expect(found?.isBreaking).toBe(true);
      expect(found && typeof found.category === 'object' && found.category !== null ? (found.category as { slug: string }).slug : '').toBeTruthy();
      expect(found && typeof found.image === 'object').toBe(true);
    });
  });

  describe('tenant-branded PWA icon', () => {
    it('renders PNG icons for allowed and fallback sizes with long-lived caching', async () => {
      const response = await request(app.getHttpServer()).get(API + '/public/pwa-icon/192').set('Host', TENANT_HOST).expect(200);
      expect(response.headers['content-type']).toContain('image/png');
      expect(response.headers['cache-control']).toContain('public');
      expect(response.headers['cache-control']).toContain('max-age=3600');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      const body = response.body as Buffer;
      expect(Buffer.isBuffer(body)).toBe(true);
      expect(body[0]).toBe(0x89);
      expect(body[1]).toBe(0x50);
      expect(body[2]).toBe(0x4e);
      expect(body[3]).toBe(0x47);
      expect(body.length).toBeGreaterThan(200);

      const fallback = await request(app.getHttpServer()).get(API + '/public/pwa-icon/9999').set('Host', TENANT_HOST).expect(200);
      expect(fallback.headers['content-type']).toContain('image/png');
      expect((fallback.body as Buffer)[0]).toBe(0x89);

      const maskable = await request(app.getHttpServer()).get(API + '/public/pwa-icon/512?maskable=1').set('Host', TENANT_HOST).expect(200);
      expect(maskable.headers['content-type']).toContain('image/png');
      expect(Buffer.isBuffer(maskable.body)).toBe(true);
    });

    it('returns 404 for an unknown host', async () => {
      await request(app.getHttpServer()).get(API + '/public/pwa-icon/192').set('Host', 'unknown.localtest.me').expect(404);
    });
  });

  describe('push subscriptions', () => {
    it('exposes a VAPID public key', async () => {
      const response = await request(app.getHttpServer()).get(API + '/public/push/vapid-key').set('Host', TENANT_HOST).expect(200);
      expect(typeof response.body.publicKey).toBe('string');
      expect(response.body.publicKey.length).toBeGreaterThan(40);
    });

    it('validates endpoints, derives the account from the session cookie and ignores a forged userId', async () => {
      await request(app.getHttpServer()).post(API + '/public/push/subscribe').set('Host', TENANT_HOST)
        .send({ subscription: { endpoint: 'http://insecure.example/push', keys: { p256dh: 'x', auth: 'y' } } })
        .expect(400);

      const endpoint = 'https://push.example.test/sub/' + randomUUID();
      const endpointHash = createHash('sha256').update(endpoint).digest('hex');
      createdSubscriptions.push(endpointHash);
      const response = await request(app.getHttpServer()).post(API + '/public/push/subscribe').set('Host', TENANT_HOST)
        .send({ subscription: { endpoint, keys: { p256dh: 'B'.repeat(80), auth: 'A'.repeat(20) } }, topics: ['breaking', 'news', 'breaking'], userId: '00000000-0000-0000-0000-000000000000' })
        .expect(201);
      expect(response.body.ok).toBe(true);
      const row = await app.get(getRepositoryToken(PushSubscription)).findOne({ where: { endpointHash } });
      expect(row).toBeTruthy();
      expect(row?.tenantId).toBeTruthy();
      expect(row?.isActive).toBe(true);
      expect(row?.userId).toBeNull();
      expect(row?.topics).toEqual(['breaking', 'news', 'breaking']);
    });

    it('binds the subscription to the verified reader when the access cookie is present', async () => {
      const endpoint = 'https://push.example.test/reader/' + randomUUID();
      const endpointHash = createHash('sha256').update(endpoint).digest('hex');
      createdSubscriptions.push(endpointHash);
      await reader.post(API + '/public/push/subscribe').set('Host', TENANT_HOST).set('x-csrf-token', readerCsrf)
        .send({ subscription: { endpoint, keys: { p256dh: 'C'.repeat(80), auth: 'D'.repeat(20) } }, topics: ['breaking'] })
        .expect(201);
      const row = await app.get(getRepositoryToken(PushSubscription)).findOne({ where: { endpointHash } });
      expect(row?.userId).toBe(readerId);
    });

    it('deactivates a subscription on unsubscribe', async () => {
      const endpoint = 'https://push.example.test/unsub/' + randomUUID();
      const endpointHash = createHash('sha256').update(endpoint).digest('hex');
      createdSubscriptions.push(endpointHash);
      await request(app.getHttpServer()).post(API + '/public/push/subscribe').set('Host', TENANT_HOST)
        .send({ subscription: { endpoint, keys: { p256dh: 'E'.repeat(80), auth: 'F'.repeat(20) } } })
        .expect(201);
      const unsub = await request(app.getHttpServer()).post(API + '/public/push/unsubscribe').set('Host', TENANT_HOST)
        .send({ endpoint }).expect(200);
      expect(unsub.body.ok).toBe(true);
      const row = await app.get(getRepositoryToken(PushSubscription)).findOne({ where: { endpointHash } });
      expect(row?.isActive).toBe(false);
    });
  });

  describe('reader preferences and bookmarks', () => {
    it('validates and merges mobile preferences, and returns enriched bookmarks', async () => {
      const feed = await request(app.getHttpServer()).get(API + '/public/mobile-feed?mode=latest&pageSize=1').set('Host', TENANT_HOST).expect(200);
      const articleId = feed.body.items[0].id as string;
      expect(articleId).toBeTruthy();

      const invalid = await reader.patch(API + '/reader/preferences').set('Host', TENANT_HOST).set('x-csrf-token', readerCsrf)
        .send({ mobile: { language: 'xx' } });
      expect(invalid.status).toBe(400);

      const updated = await reader.patch(API + '/reader/preferences').set('Host', TENANT_HOST).set('x-csrf-token', readerCsrf)
        .send({
          language: 'en', categories: ['politics'], breakingAlerts: true,
          mobile: { language: 'en', theme: 'dark', viewMode: 'list', district: 'hyderabad', categories: ['politics'], breakingAlerts: true },
        })
        .expect(200);
      expect(updated.body.preferences.language).toBe('en');
      expect(updated.body.preferences.mobile.theme).toBe('dark');
      expect(updated.body.preferences.mobile.viewMode).toBe('list');
      expect(updated.body.preferences.mobile.district).toBe('hyderabad');

      const fetched = await reader.get(API + '/reader/preferences').set('Host', TENANT_HOST).expect(200);
      expect(fetched.body.preferences.mobile.language).toBe('en');

      // Bookmark toggle on, enriched list shape, toggle off.
      const first = await reader.post(API + '/reader/bookmarks/' + articleId).set('Host', TENANT_HOST).set('x-csrf-token', readerCsrf).expect(201);
      expect(first.body.bookmarked).toBe(true);
      const list = await reader.get(API + '/reader/bookmarks').set('Host', TENANT_HOST).expect(200);
      expect(Array.isArray(list.body)).toBe(true);
      const row = (list.body as Array<{ articleId: string; article: Record<string, unknown>; savedAt: string }>).find((item) => item.articleId === articleId);
      expect(row).toBeTruthy();
      expect(row?.savedAt).toBeTruthy();
      expect(row?.article).toMatchObject({ id: articleId });
      expect(typeof row?.article.titleTe).toBe('string');
      expect(typeof row?.article.url).toBe('string');
      expect(row?.article.category).toBeTruthy();

      const second = await reader.post(API + '/reader/bookmarks/' + articleId).set('Host', TENANT_HOST).set('x-csrf-token', readerCsrf).expect(201);
      expect(second.body.bookmarked).toBe(false);

      // Restore defaults so later suites are not affected.
      await reader.patch(API + '/reader/preferences').set('Host', TENANT_HOST).set('x-csrf-token', readerCsrf)
        .send({ language: 'te', categories: [], districts: [], breakingAlerts: false, mobile: DEFAULT_MOBILE_PREFS });
    });

    it('requires authentication for reader endpoints', async () => {
      await request(app.getHttpServer()).get(API + '/reader/bookmarks').set('Host', TENANT_HOST).expect(401);
      await request(app.getHttpServer()).get(API + '/reader/preferences').set('Host', TENANT_HOST).expect(401);
    });
  });

  describe('newsroom mobile fields', () => {
    it('persists short summary and mobile cover, rejects foreign media, and exposes them in the mobile feed', async () => {
      const feed = await request(app.getHttpServer()).get(API + '/public/mobile-feed?mode=latest&pageSize=5').set('Host', TENANT_HOST).expect(200);
      const target = feed.body.items[0] as { id: string };
      const articleResponse = await admin.get(API + '/admin/articles/' + target.id).set('Host', TENANT_HOST).expect(200);
      const article = articleResponse.body as Record<string, unknown> & { id: string; imageId: string | null; tags: Array<{ name: string }> };
      expect(article).toHaveProperty('mobileImage');
      expect(article).toHaveProperty('shortSummaryTe');

      const body = {
        titleTe: article.titleTe, titleEn: article.titleEn ?? null,
        summaryTe: article.summaryTe ?? null, shortSummaryTe: 'మొబైల్ కార్డ్ కోసం చిన్న సమరీ',
        bodyTe: article.bodyTe, categoryId: article.categoryId, districtId: article.districtId ?? null,
        authorId: article.authorId ?? null, imageId: article.imageId ?? null, mobileImageId: article.imageId ?? null,
        imageCaption: article.imageCaption ?? null, imageCredit: article.imageCredit ?? null,
        tags: (article.tags ?? []).map((tag) => tag.name), status: 'published', isBreaking: Boolean(article.isBreaking),
        isPremium: Boolean(article.isPremium), allowComments: Boolean(article.allowComments), sendPush: false,
        seoTitle: article.seoTitle ?? null, seoDescription: article.seoDescription ?? null,
        publishedAt: article.publishedAt ? new Date(String(article.publishedAt)).toISOString() : null,
      };

      await admin.patch(API + '/admin/articles/' + target.id).set('Host', TENANT_HOST).set('x-csrf-token', adminCsrf)
        .send({ ...body, mobileImageId: randomUUID() }).expect(400);

      const saved = await admin.patch(API + '/admin/articles/' + target.id).set('Host', TENANT_HOST).set('x-csrf-token', adminCsrf).send(body);
      expect([200, 201]).toContain(saved.status);
      expect(saved.body.shortSummaryTe).toBe('మొబైల్ కార్డ్ కోసం చిన్న సమరీ');
      expect(saved.body.mobileImageId).toBe(article.imageId);

      const updatedFeed = await request(app.getHttpServer()).get(API + '/public/mobile-feed?mode=latest&pageSize=20').set('Host', TENANT_HOST).expect(200);
      const item = (updatedFeed.body.items as Array<Record<string, unknown>>).find((row) => row.id === target.id);
      expect(item?.shortSummaryTe).toBe('మొబైల్ కార్డ్ కోసం చిన్న సమరీ');
      expect(typeof item?.mobileImageUrl === 'string' || item?.mobileImageUrl === null).toBe(true);
      if (article.imageId) expect(typeof item?.mobileImageUrl).toBe('string');
      expect(item?.mobileImage).toBeTruthy();
    });
  });

  describe('tenant resolution', () => {
    it('accepts .localhost subdomains outside production', async () => {
      const response = await request(app.getHttpServer()).get(API + '/public/config').set('Host', 'demo.localhost').expect(200);
      expect(response.body.tenant.slug).toBe('demo');
    });
  });
});
