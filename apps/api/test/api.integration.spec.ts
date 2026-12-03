import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import request from 'supertest';
import type { SuperAgentTest } from 'supertest';
import { AppModule } from '../src/app.module';

const TENANT_HOST = 'demo.localtest.me';
const PLATFORM_HOST = 'platform.localtest.me';
const API = '/api';

describe('API integration (tenant + auth + analytics)', () => {
  let app: INestApplication;
  let admin: SuperAgentTest;
  let superadmin: SuperAgentTest;
  let csrf = '';
  let articleId = '';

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
    superadmin = request.agent(app.getHttpServer()) as unknown as SuperAgentTest;
    const login = await admin.post(API + '/auth/login').set('Host', TENANT_HOST).send({ email: 'admin@demo.test', password: 'DemoAdmin#2026' }).expect(201);
    csrf = login.body.csrfToken;
    expect(login.body.user.role).toBe('tenant_admin');
    await superadmin.post(API + '/auth/login').set('Host', PLATFORM_HOST).send({ email: 'super@platform.local', password: 'SuperAdmin#2026' }).expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves health without a tenant', async () => {
    const response = await request(app.getHttpServer()).get('/health').expect(200);
    expect(response.body.status).toBe('ok');
  });

  it('resolves the tenant from the Host header and rejects unknown hosts', async () => {
    const ok = await request(app.getHttpServer()).get(API + '/public/config').set('Host', TENANT_HOST).expect(200);
    expect(ok.body.tenant.name).toBeTruthy();
    await request(app.getHttpServer()).get(API + '/public/config').set('Host', 'unknown.localtest.me').expect(404);
  });

  it('does not expose tenant admin APIs on the platform host', async () => {
    await superadmin.get(API + '/admin/articles').set('Host', PLATFORM_HOST).expect(403);
  });

  it('requires CSRF for cookie-authenticated mutations', async () => {
    const response = await admin.delete(API + '/admin/epaper/00000000-0000-0000-0000-000000000000').set('Host', TENANT_HOST);
    expect([403, 404]).toContain(response.status);
    if (response.status === 404) throw new Error('CSRF guard did not run before the controller');
    expect(response.body.message).toContain('CSRF');
  });

  it('returns analytics data for staff with analytics.view', async () => {
    const response = await admin.get(API + '/admin/analytics/overview?days=7').set('Host', TENANT_HOST).expect(200);
    expect(response.body.range).toBe(7);
    expect(Array.isArray(response.body.series)).toBe(true);
    expect(response.body.series).toHaveLength(7);
  });

  it('records an article view at most once per session and rejects invalid ids', async () => {
    const feed = await request(app.getHttpServer()).get(API + '/public/articles?limit=1').set('Host', TENANT_HOST).expect(200);
    articleId = feed.body.items?.[0]?.id ?? '';
    expect(articleId).not.toBe('');
    const payload = { articleId, session: 'jest-' + Date.now() + '-' + Math.random().toString(36).slice(2) };
    const first = await request(app.getHttpServer()).post(API + '/public/views').set('Host', TENANT_HOST).send(payload).expect(201);
    const second = await request(app.getHttpServer()).post(API + '/public/views').set('Host', TENANT_HOST).send(payload).expect(201);
    expect(first.body.recorded).toBe(true);
    expect(second.body.recorded).toBe(false);
    await request(app.getHttpServer()).post(API + '/public/views').set('Host', TENANT_HOST).send({ articleId: 'not-a-uuid' }).expect(400);
  });

  it('serves platform analytics only to the platform owner', async () => {
    await admin.get(API + '/superadmin/analytics').set('Host', TENANT_HOST).expect(403);
    const response = await superadmin.get(API + '/superadmin/analytics?days=7').set('Host', PLATFORM_HOST).expect(200);
    expect(response.body.range).toBe(7);
    expect(response.body.series).toHaveLength(7);
  });

  it('reports Google sign-in as disabled when credentials are absent', async () => {
    const response = await request(app.getHttpServer()).get(API + '/auth/google/status').set('Host', TENANT_HOST).expect(200);
    expect(response.body.enabled).toBe(false);
  });

  it('allows a staff mutation with a valid CSRF token and validates input', async () => {
    const response = await admin
      .post(API + '/admin/epaper/pages/00000000-0000-0000-0000-000000000000/clips')
      .set('Host', TENANT_HOST)
      .set('x-csrf-token', csrf)
      .send({ x: 0, y: 0, width: 100, height: 100 });
    expect(response.status).toBe(404);
  });
});