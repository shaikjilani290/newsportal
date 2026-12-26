import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { createTestApp, TEST_TENANT, type TestApp } from './helpers';

describe('rate-limit, internal-header and input boundaries', () => {
  let ctx: TestApp;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('ignores forged internal and tenant headers from external callers', async () => {
    const res = await ctx.request
      .post('/api/auth/login')
      .set('Host', TEST_TENANT)
      .set('x-tenant-slug', 'platform')
      .set('x-platform-context', '1')
      .set('x-internal-token', 'forged')
      .send({ email: 'admin@demo.test', password: 'DemoAdmin#2026' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('tenant_admin');
  });

  it('never exempts sensitive auth routes from rate limiting for an internal token', async () => {
    const isolated = await createTestApp();
    try {
      const { AppConfigService } = await import('../src/config/app-config.service');
      const token = isolated.app.get(AppConfigService).value.INTERNAL_API_TOKEN;
      const attempt = () => isolated.request.post('/api/auth/login').set('Host', TEST_TENANT).set('x-internal-token', token).send({ email: 'rate-limit@demo.test', password: 'wrong-password-1' });
      for (let i = 0; i < 12; i += 1) {
        const res = await attempt();
        expect(res.status).toBe(401);
      }
      const limited = await attempt();
      expect(limited.status).toBe(429);
    } finally {
      await isolated.close();
    }
  });

  it('rejects unsafe payloads and sanitizes stored content', async () => {
    const login = await ctx.request.post('/api/auth/login').set('Host', TEST_TENANT).send({ email: 'admin@demo.test', password: 'DemoAdmin#2026' });
    expect(login.status).toBe(201);
    const auth = (login.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]).join('; ');
    const csrf = login.body.csrfToken as string;
    const send = (method: 'post' | 'patch' | 'delete', path: string, body?: unknown) => {
      const req = (ctx.request as unknown as Record<string, (p: string) => request.Test>)[method](path).set('Host', TEST_TENANT).set('Cookie', auth).set('x-csrf-token', csrf);
      return body === undefined ? req : req.send(body as object);
    };
    await send('post', '/api/admin/site/menus', { name: 'Bad', items: [{ labelTe: 'x', url: 'javascript:alert(1)' }] }).expect(400);
    await send('post', '/api/admin/menus', { name: 'Bad legacy', items: [{ labelTe: 'x', url: '//evil.com' }] }).expect(400);
    await send('post', '/api/admin/site/pages', { slug: 'safe-page', titleTe: 'పేజీ', bodyTe: '<p>ok</p><script>alert(1)</script>', isPublished: true }).expect(201);
    const pages = await ctx.request.get('/api/admin/site/pages').set('Host', TEST_TENANT).set('Cookie', auth).expect(200);
    const saved = pages.body.find((p: { slug: string }) => p.slug === 'safe-page');
    expect(saved.bodyTe).toContain('<p>ok</p>');
    expect(saved.bodyTe).not.toMatch(/script/i);
    await send('delete', '/api/admin/site/pages/' + saved.id).expect(200);
    await send('post', '/api/admin/site/ads', { name: 'Clean Ad', slot: 'header', type: 'html', html: '<script>alert(1)</script>' }).expect(201);
    await send('post', '/api/admin/ads', { name: 'Clean Ad Legacy', slot: 'header', type: 'html', html: '<div onclick="x"><a href="https://example.com">Go</a></div>' }).expect(201);
    const ads = await ctx.request.get('/api/admin/site/ads').set('Host', TEST_TENANT).set('Cookie', auth).expect(200);
    const clean = ads.body.find((a: { name: string }) => a.name === 'Clean Ad');
    const legacy = ads.body.find((a: { name: string }) => a.name === 'Clean Ad Legacy');
    expect(clean.html).toBeNull();
    expect(legacy.html).toContain('href="https://example.com"');
    expect(legacy.html).not.toMatch(/onclick|script/i);
    await send('delete', '/api/admin/site/ads/' + clean.id).expect(200);
    await send('delete', '/api/admin/site/ads/' + legacy.id).expect(200);
    await send('post', '/api/admin/ads', { name: 'Bad Legacy', slot: 'header', type: 'image', targetUrl: 'javascript:alert(1)' }).expect(400);
    await send('post', '/api/admin/redirects', { fromPath: '//evil.com', toPath: '/safe', statusCode: 301 }).expect(400);
    await send('post', '/api/admin/redirects', { fromPath: '/old', toPath: 'javascript:alert(1)', statusCode: 301 }).expect(400);
  });

  it('promotes due scheduled articles exactly once and leaves future ones scheduled', async () => {
    const { ScheduledPublishService } = await import('../src/admin/scheduled-publish.service');
    const { DataSource } = await import('typeorm');
    const ds = ctx.app.get(DataSource);
    const service = ctx.app.get(ScheduledPublishService);
    const tenant = await ds.query("SELECT id FROM tenants WHERE slug = 'demo'");
    const category = await ds.query('SELECT id FROM categories WHERE tenant_id = ? LIMIT 1', [tenant[0].id]);
    const user = await ds.query('SELECT id FROM users WHERE tenant_id = ? LIMIT 1', [tenant[0].id]);
    const inserted: string[] = [];
    const insert = async (title: string, scheduledAt: Date) => {
      const id = randomUUID();
      await ds.query(
        "INSERT INTO articles (id, tenant_id, category_id, author_id, title_te, slug, body_te, status, scheduled_at, published_at, created_by, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, '<p>x</p>', 'scheduled', ?, NULL, ?, ?, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))",
        [id, tenant[0].id, category[0].id, user[0].id, title, 'sched-' + id, scheduledAt, user[0].id, user[0].id],
      );
      inserted.push(id);
      return id;
    };
    const dueId = await insert('Due story', new Date(Date.now() - 60_000));
    const futureId = await insert('Future story', new Date(Date.now() + 3600_000));
    try {
      const count = await service.runOnce(new Date());
      expect(count).toBeGreaterThanOrEqual(1);
      const rows = await ds.query('SELECT id, status, published_at, scheduled_at FROM articles WHERE id IN (?, ?)', [dueId, futureId]);
      const due = rows.find((r: { id: string }) => r.id === dueId);
      const future = rows.find((r: { id: string }) => r.id === futureId);
      expect(due.status).toBe('published');
      expect(due.published_at).toBeTruthy();
      expect(due.scheduled_at).toBeNull();
      expect(future.status).toBe('scheduled');
      expect(await service.runOnce(new Date())).toBe(0);
    } finally {
      await ds.query('DELETE FROM articles WHERE id IN (?, ?)', [dueId, futureId]);
      void inserted;
    }
  });
});
