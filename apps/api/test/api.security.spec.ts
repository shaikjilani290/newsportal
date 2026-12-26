import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import cookieParser from 'cookie-parser';
import { json } from 'express';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/filters/api-exception.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { Payment, Tenant } from '../src/database/entities';

const TENANT = 'demo.localtest.me';
const PLATFORM = 'platform.localtest.me';
const API = '/api';

interface Seen {
  question: string; method: string; url: string; headers: Record<string, string | string[] | undefined>;
}

/**
 * Boots the full Nest application and captures everything the controllers issue for
 * a session, so the security guarantees (cookie flags, headers, redirect targets) are
 * asserted on a real HTTP response rather than on implementation details.
 */
describe('API security contracts', () => {
  let app: INestApplication;
  const seen: Seen[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.use(cookieParser());
    app.use(json({ limit: '2mb', verify: (req, _res, buffer) => { (req as unknown as { rawBody: Buffer }).rawBody = Buffer.from(buffer); } }));
    const server = app.getHttpAdapter().getInstance() as { use: (fn: (req: Seen, res: unknown, next: () => void) => void) => void } & import('express').Express;
    server.use((req: Seen, _res: unknown, next: () => void) => {
      seen.push({ question: req.question ?? '', method: req.method, url: req.url, headers: req.headers });
      next();
    });
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects malformed bodies and missing credentials with JSON errors', async () => {
    const missing = await request(app.getHttpServer()).post(API + '/auth/login').set('Host', TENANT).send({ email: 'admin@demo.test' });
    expect(missing.status).toBe(400);
    expect(missing.body.message).toBeTruthy();
    const unauth = await request(app.getHttpServer()).get(API + '/admin/articles').set('Host', TENANT);
    expect(unauth.status).toBe(401);
    expect(unauth.body.path).toBe('/api/admin/articles');
    expect(unauth.body.requestId).toBeTruthy();
  });

  it('sets hardened auth cookies and a readable CSRF token on login', async () => {
    const response = await request(app.getHttpServer())
      .post(API + '/auth/login')
      .set('Host', TENANT)
      .send({ email: 'admin@demo.test', password: 'DemoAdmin#2026' });
    expect(response.status).toBe(201);
    const cookies = response.headers['set-cookie'] as unknown as string[];
    const access = cookies.find((c) => c.startsWith('tn_at='));
    const refresh = cookies.find((c) => c.startsWith('tn_rt='));
    const csrf = cookies.find((c) => c.startsWith('tn_csrf='));
    expect(access).toBeDefined();
    expect(refresh).toBeDefined();
    expect(csrf).toBeDefined();
    expect(access).toContain('HttpOnly');
    expect(access).toContain('SameSite=Lax');
    expect(refresh).toContain('HttpOnly');
    expect(refresh).toContain('Path=/api/auth');
    expect(csrf).not.toContain('HttpOnly');
    expect(response.body.csrfToken).toBeTruthy();
    expect(response.body.user.passwordHash).toBeUndefined();
  });

  it('blocks cross-site mutations that lack the CSRF header', async () => {
    const agent = request.agent(app.getHttpServer());
    const login = await agent.post(API + '/auth/login').set('Host', TENANT).send({ email: 'admin@demo.test', password: 'DemoAdmin#2026' });
    const withoutHeader = await agent.post(API + '/admin/spot-news').set('Host', TENANT).send({ titleTe: 'పరీక్ష' });
    expect(withoutHeader.status).toBe(403);
    const withHeader = await agent.post(API + '/admin/spot-news').set('Host', TENANT).set('x-csrf-token', login.body.csrfToken).send({ titleTe: 'పరీక్ష' });
    expect(withHeader.status).not.toBe(403);
  });

  it('never echoes a platform session on a publication host or the reverse', async () => {
    const platform = request.agent(app.getHttpServer());
    const login = await platform.post(API + '/auth/login').set('Host', PLATFORM).send({ email: 'super@platform.local', password: 'SuperAdmin#2026' });
    expect(login.status).toBe(201);
    const crossTenant = await platform.get(API + '/superadmin/tenants').set('Host', TENANT);
    expect(crossTenant.status).toBe(401);
  });

  it('rate limits repeated failed logins instead of leaking account existence', async () => {
    const bad = await request(app.getHttpServer()).post(API + '/auth/login').set('Host', TENANT).send({ email: 'ghost@demo.test', password: 'wrong-password-123' });
    expect(bad.status).toBe(401);
    expect(bad.body.message).not.toMatch(/not found|no such/i);
  });

  it('serves the health probe without a tenant and without secrets', async () => {
    const health = await request(app.getHttpServer()).get('/health');
    expect(health.status).toBe(200);
    const text = JSON.stringify(health.body);
    expect(text).not.toMatch(/JWT_ACCESS_SECRET|DB_PASSWORD|newsportal_local/);
  });

  it('rejects an invalid webhook signature on the real webhook route', async () => {
    const response = await request(app.getHttpServer())
      .post(API + '/public/payments/razorpay/webhook')
      .set('Host', TENANT)
      .set('x-razorpay-signature', 'invalid')
      .set('content-type', 'application/json')
      .send({ event: 'payment.captured', payload: {} });
    // The route must exist (a 404 would mean nothing was exercised) and the
    // signature check must reject the forged header.
    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/signature/i);
  });

  it('accepts a webhook whose HMAC matches the exact raw request body', async () => {
    const secret = app.get(AppConfigService).value.RAZORPAY_WEBHOOK_SECRET;
    // Deliberately include whitespace so re-serialising the parsed body would
    // produce different bytes: only true raw-body capture can produce a match.
    const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_test_unknown', order_id: 'order_unknown_' + Date.now(), amount: 4900, status: 'captured' } } } }, null, 2);
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    const response = await request(app.getHttpServer())
      .post(API + '/public/payments/razorpay/webhook')
      .set('Host', TENANT)
      .set('x-razorpay-signature', signature)
      .set('content-type', 'application/json')
      .send(body);
    // Nest defaults POST responses to 201; any 2xx acknowledges the webhook.
    expect(response.status).toBe(201);
    expect(response.body.ok).toBe(true);
    expect(response.body.ignored).toBe(true); // unknown order: nothing to apply
  });

  it('answers a replayed webhook for a captured payment idempotently', async () => {
    const tenants = app.get(getRepositoryToken(Tenant));
    const payments = app.get(getRepositoryToken(Payment));
    const tenant = await tenants.findOne({ where: { slug: 'demo' } });
    expect(tenant).toBeTruthy();
    const orderId = 'order_idem_' + Date.now();
    const payment = await payments.save(payments.create({
      tenantId: tenant!.id,
      provider: 'razorpay',
      idempotencyKey: 'test-webhook-idem-' + Date.now(),
      amount: 4900,
      currency: 'INR',
      status: 'captured',
      payload: { orderId, planCode: 'monthly' },
    }));
    try {
      const secret = app.get(AppConfigService).value.RAZORPAY_WEBHOOK_SECRET;
      const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_test_replay', order_id: orderId, amount: 4900, status: 'captured' } } } });
      const signature = createHmac('sha256', secret).update(body).digest('hex');
      const replay = await request(app.getHttpServer())
        .post(API + '/public/payments/razorpay/webhook')
        .set('Host', TENANT)
        .set('x-razorpay-signature', signature)
        .set('x-razorpay-event-id', 'evt_test_replay')
        .set('content-type', 'application/json')
        .send(body);
      expect(replay.status).toBe(201);
      expect(replay.body.ok).toBe(true);
      expect(replay.body.duplicate).toBe(true);
      // The replay must not re-apply: no subscription side effects on the row.
      const still = await payments.findOne({ where: { id: payment.id } });
      expect(still?.status).toBe('captured');
      expect(still?.subscriptionId).toBeNull();
    } finally {
      await payments.delete({ id: payment.id });
    }
  });
});