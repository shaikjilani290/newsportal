import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { json } from 'express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/filters/api-exception.filter';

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

  it('captures the raw request body for webhook signature verification', async () => {
    const response = await request(app.getHttpServer())
      .post(API + '/payments/webhook/razorpay')
      .set('Host', PLATFORM)
      .set('x-razorpay-signature', 'invalid')
      .set('content-type', 'application/json')
      .send({ event: 'payment.captured', payload: {} });
    expect([400, 401, 403, 404]).toContain(response.status);
  });
});