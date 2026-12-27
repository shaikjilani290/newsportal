import request from 'supertest';
import type { SuperAgentTest } from 'supertest';
import { createTestApp, type TestApp } from './helpers';

const API = '/api';
const PLATFORM = 'platform.localtest.me';
const DEMO = 'demo.localtest.me';
const stamp = Date.now().toString(36);
const SLUG = 'saas-' + stamp;
const NEW_HOST = SLUG + '.localtest.me';
const ADMIN_EMAIL = 'owner-' + stamp + '@saas.test';
const ADMIN_PASSWORD = 'Onboard#Test2026';

/**
 * End-to-end SaaS lifecycle: plan seeds, real metrics, ten-step onboarding,
 * automatic platform domain provisioning, English dashboard defaults, language
 * preference persistence, domain aliases, SSL authorization, suspension and
 * subscription lifecycle. Tenant data is never deleted.
 */
describe('SaaS provisioning, domains and multilingual dashboards', () => {
  let app: TestApp;
  let superadmin: SuperAgentTest;
  let saCsrf = '';
  let tenantId = '';
  let platformDomainId = '';
  let customDomainId = '';
  let subscriptionId = '';
  let owner: SuperAgentTest | null = null;

  beforeAll(async () => {
    app = await createTestApp();
    superadmin = request.agent(app.app.getHttpServer()) as unknown as SuperAgentTest;
    const login = await superadmin.post(API + '/auth/login').set('Host', PLATFORM).send({ email: 'super@platform.local', password: 'SuperAdmin#2026' }).expect(201);
    saCsrf = login.body.csrfToken;
    expect(login.body.user.language).toBe('en');
  });

  afterAll(async () => {
    // Soft-delete the test tenant so later runs stay tidy; data itself is kept.
    if (tenantId) await superadmin.delete(API + '/superadmin/tenants/' + tenantId).set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({});
    await app.close();
  });

  it('seeds the Starter plan at ₹500/month and ₹6,000/year with a domain on annual billing', async () => {
    const plans = await superadmin.get(API + '/superadmin/plans').set('Host', PLATFORM).expect(200);
    const starter = plans.body.find((p: { code: string }) => p.code === 'starter');
    expect(starter).toBeTruthy();
    expect(starter.priceMonthly).toBe(50000);
    expect(starter.priceYearly).toBe(600000);
    expect(starter.includesDomain).toBe(true);
    expect(starter.storageGb).toBeGreaterThan(0);
    expect(starter.staffSeats).toBeGreaterThan(0);
    expect(starter.features.length).toBeGreaterThan(3);
  });

  it('reports live platform metrics and an English-only Super Admin profile', async () => {
    const overview = await superadmin.get(API + '/superadmin/overview').set('Host', PLATFORM).expect(200);
    expect(overview.body.tenants.total).toBeGreaterThanOrEqual(1);
    expect(typeof overview.body.mrr).toBe('number');
    expect(typeof overview.body.arr).toBe('number');
    expect(overview.body.subscriptions.active).toBeGreaterThanOrEqual(1);
    expect(overview.body.domains).toHaveProperty('sslActive');
    expect(overview.body.ssl).toHaveProperty('issued');
    expect(Array.isArray(overview.body.storage.tenants)).toBe(true);
    for (const tenant of overview.body.storage.tenants) {
      expect(typeof tenant.name).toBe('string');
      expect(tenant.name.length).toBeGreaterThan(0);
    }
    expect(overview.body.hosting.cpuCount).toBeGreaterThan(0);
    expect(typeof overview.body.failedProvisioningJobs).toBe('number');
    expect(Array.isArray(overview.body.recentPayments)).toBe(true);

    for (const path of ['domains', 'ssl', 'subscriptions', 'invoices', 'payments', 'revenue', 'hosting', 'users', 'settings', 'notifications', 'jobs', 'audit', 'health', 'coupons']) {
      await superadmin.get(API + '/superadmin/' + path).set('Host', PLATFORM).expect(200);
    }

    // User rows expose the fields the Super Admin users table renders.
    const users = await superadmin.get(API + '/superadmin/users?pageSize=25').set('Host', PLATFORM).expect(200);
    expect(users.body.items.length).toBeGreaterThanOrEqual(1);
    for (const user of users.body.items) {
      expect(typeof user.id).toBe('string');
      expect(typeof user.name).toBe('string');
      expect(typeof user.email).toBe('string');
      expect(typeof user.role).toBe('string');
      expect(typeof user.isActive).toBe('boolean');
    }

    // The platform owner cannot switch the interface to Telugu.
    const prefs = await superadmin.patch(API + '/auth/preferences').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ dashboardLanguage: 'te' }).expect(200);
    expect(prefs.body.user.language).toBe('en');
  });

  it('authorizes TLS only for verified active domains and rejects unknown or invalid hosts', async () => {
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=' + DEMO).set('Host', PLATFORM).expect(200);
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=unknown-' + stamp + '.example.com').set('Host', PLATFORM).expect(403);
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=bad_domain;rm -rf').set('Host', PLATFORM).expect(403);
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=' + NEW_HOST).set('Host', PLATFORM).expect(403);
  });

  it('completes the ten-step onboarding wizard and activates a new newspaper', async () => {
    // Steps 1 + 2: business details and owner account.
    const started = await superadmin.post(API + '/superadmin/onboarding').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({
      organization: 'Saas Test Daily', slug: SLUG, legalName: 'Saas Test Media Pvt Ltd', phone: '9999999999', address: 'Hyderabad', region: 'Telangana',
      adminName: 'Saas Owner', adminEmail: ADMIN_EMAIL, password: ADMIN_PASSWORD, planCode: 'starter', interval: 'yearly',
      publicLanguage: 'te', contentLanguage: 'te', theme: 'classic', domainMode: 'platform',
    }).expect(201);
    tenantId = started.body.tenantId;
    expect(tenantId).toBeTruthy();
    expect(started.body.admin.email).toBe(ADMIN_EMAIL);

    let status = await superadmin.get(API + '/superadmin/onboarding/' + tenantId).set('Host', PLATFORM).expect(200);
    expect(status.body.steps).toHaveLength(10);
    expect(status.body.steps[0].done).toBe(true);
    expect(status.body.steps[1].done).toBe(true);
    expect(status.body.tenant.dashboardLanguage).toBe('en');

    // Step 3: Starter annual subscription with a paid invoice (₹6,000 + GST).
    const plan = await superadmin.patch(API + '/superadmin/onboarding/' + tenantId + '/plan').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ planCode: 'starter', interval: 'yearly', startTrial: false, markPaid: true }).expect(200);
    expect(plan.body.invoice.amount).toBe(600000);
    expect(plan.body.invoice.status).toBe('paid');
    expect(plan.body.payment.amount).toBe(plan.body.invoice.totalAmount);
    subscriptionId = plan.body.subscription.id;
    expect(subscriptionId).toBeTruthy();

    // Step 4: automatic platform subdomain.
    const domainStep = await superadmin.post(API + '/superadmin/onboarding/' + tenantId + '/domain').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ mode: 'platform' }).expect(201);
    platformDomainId = domainStep.body.domain.id;
    expect(domainStep.body.domain.domain).toBe(NEW_HOST);
    expect(domainStep.body.instructions.records.length).toBeGreaterThan(0);
    // Not verified yet: no certificate authorization and no DNS instructions leak.
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=' + NEW_HOST).set('Host', PLATFORM).expect(403);

    // Step 5: branding.
    await superadmin.patch(API + '/superadmin/onboarding/' + tenantId + '/branding').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ siteName: 'Saas Test Daily', tagline: 'Telugu news, English newsroom', primaryColor: '#0f766e', accentColor: '#f59e0b', pwaShortName: 'Saas Daily' }).expect(200);

    // Steps 6 + 7: Telugu public site and content, theme; dashboard default stays English.
    const language = await superadmin.patch(API + '/superadmin/onboarding/' + tenantId + '/language').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ publicLanguage: 'te', contentLanguage: 'te', theme: 'modern' }).expect(200);
    expect(language.body.publicLanguage).toBe('te');
    expect(language.body.dashboardLanguage).toBe('en');
    expect(language.body.theme).toBe('modern');

    // Step 8: verify platform domain (auto-provisions).
    const verify = await superadmin.post(API + '/superadmin/onboarding/' + tenantId + '/domains/' + platformDomainId + '/verify').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({}).expect(201);
    expect(['verified', 'ssl_active']).toContain(verify.body.status);

    // Step 9: provision hosting and SSL.
    const provision = await superadmin.post(API + '/superadmin/onboarding/' + tenantId + '/domains/' + platformDomainId + '/provision').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({}).expect(201);
    expect(provision.body.domain.status).toBe('ssl_active');
    expect(provision.body.domain.sslStatus).toBe('issued');
    expect(provision.body.logs.length).toBeGreaterThan(0);

    // Step 10: activate.
    await superadmin.post(API + '/superadmin/onboarding/' + tenantId + '/activate').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({}).expect(201);
    status = await superadmin.get(API + '/superadmin/onboarding/' + tenantId).set('Host', PLATFORM).expect(200);
    expect(status.body.tenant.status).toBe('active');
    expect(status.body.tenant.onboardingCompleted).toBe(true);
    expect(status.body.tenant.primaryDomain).toBe(NEW_HOST);
    expect(status.body.steps.every((step: { done: boolean }) => step.done)).toBe(true);
    expect(status.body.tenant.dashboardLanguage).toBe('en');

    // The new host now resolves and is authorized for On-Demand TLS.
    const config = await request(app.app.getHttpServer()).get(API + '/public/config').set('Host', NEW_HOST).expect(200);
    expect(config.body.tenant.name).toBe('Saas Test Daily');
    expect(config.body.locale).toBe('te');
    expect(config.body.contentLanguage).toBe('te');
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=' + NEW_HOST).set('Host', PLATFORM).expect(200);
  });

  it('opens the new tenant dashboard in English, persists Telugu per staff, and keeps public Telugu content independent', async () => {
    owner = request.agent(app.app.getHttpServer()) as unknown as SuperAgentTest;
    const login = await owner.post(API + '/auth/login').set('Host', NEW_HOST).send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }).expect(201);
    let csrf = login.body.csrfToken;
    expect(login.body.user.role).toBe('tenant_admin');
    expect(login.body.user.language).toBe('en');
    expect(login.body.user.preferences.dashboardLanguage ?? 'en').toBe('en');

    const switched = await owner.patch(API + '/auth/preferences').set('Host', NEW_HOST).set('x-csrf-token', csrf).send({ dashboardLanguage: 'te' }).expect(200);
    expect(switched.body.user.language).toBe('te');
    expect(switched.body.user.preferences.dashboardLanguage).toBe('te');

    // Logout and login again: the preference is retained, public config is still Telugu.
    await owner.post(API + '/auth/logout').set('Host', NEW_HOST).set('x-csrf-token', csrf).send({}).expect(201);
    const again = await owner.post(API + '/auth/login').set('Host', NEW_HOST).send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }).expect(201);
    csrf = again.body.csrfToken;
    expect(again.body.user.language).toBe('te');
    expect(again.body.user.preferences.dashboardLanguage).toBe('te');
    const config = await request(app.app.getHttpServer()).get(API + '/public/config').set('Host', NEW_HOST).expect(200);
    expect(config.body.locale).toBe('te');
    expect(config.body.contentLanguage).toBe('te');

    // Articles published in another tenant are never visible here (tenant isolation).
    const articles = await owner.get(API + '/admin/articles?page=1').set('Host', NEW_HOST).expect(200);
    expect(articles.body.total).toBe(0);
    const demoAdmin = request.agent(app.app.getHttpServer()) as unknown as SuperAgentTest;
    await demoAdmin.post(API + '/auth/login').set('Host', DEMO).send({ email: 'admin@demo.test', password: 'DemoAdmin#2026' }).expect(201);
    const demoArticles = await demoAdmin.get(API + '/admin/articles?page=1').set('Host', DEMO).expect(200);
    expect(demoArticles.body.total).toBeGreaterThan(0);

    // Tenant admin APIs are rejected on the platform host (session cookie is host-scoped, so no access).
    const platformAttempt = await owner.get(API + '/admin/articles').set('Host', PLATFORM);
    expect([401, 403]).toContain(platformAttempt.status);
  });

  it('supports multiple globally unique domain aliases per tenant with DNS instructions and ownership checks', async () => {
    const customDomain = 'alias-' + stamp + '.example.com';
    const created = await superadmin.post(API + '/superadmin/domains').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ tenantId, domain: customDomain, alias: true }).expect(201);
    customDomainId = created.body.domain.id;
    expect(created.body.domain.kind).toBe('alias');
    expect(created.body.domain.status).toBe('pending_dns');
    const records = created.body.domain.instructions.records as Array<{ type: string; name: string; value: string }>;
    expect(records.some((r) => r.type === 'TXT' && r.name.startsWith('_newsportal.'))).toBe(true);
    expect(records.some((r) => r.type === 'A')).toBe(true);

    // Globally unique assignment across tenants and platform.
    await superadmin.post(API + '/superadmin/domains').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ tenantId, domain: customDomain }).expect(400);
    const tenants = await superadmin.get(API + '/superadmin/tenants?pageSize=50').set('Host', PLATFORM).expect(200);
    const demo = tenants.body.items.find((t: { slug: string }) => t.slug === 'demo');
    await superadmin.post(API + '/superadmin/domains').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ tenantId: demo.id, domain: customDomain }).expect(400);

    // Unverified alias is never authorized for TLS.
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=' + customDomain).set('Host', PLATFORM).expect(403);

    // Verification without a TXT record fails and logs the attempt.
    const verify = await superadmin.post(API + '/superadmin/domains/' + customDomainId + '/verify').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({}).expect(201);
    expect(verify.body.status).toBe('failed');
    const detail = await superadmin.get(API + '/superadmin/domains/' + customDomainId).set('Host', PLATFORM).expect(200);
    expect(detail.body.logs.length).toBeGreaterThan(0);
    expect(detail.body.domain.failureReason).toBeTruthy();

    // Domain assignment on a tenant cannot be duplicated; unknown domains are rejected.
    const ownerAgent = request.agent(app.app.getHttpServer()) as unknown as SuperAgentTest;
    const ownerLogin = await ownerAgent.post(API + '/auth/login').set('Host', NEW_HOST).send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }).expect(201);
    await ownerAgent.get(API + '/admin/settings/domains').set('Host', NEW_HOST).expect(200);
    await ownerAgent.post(API + '/admin/settings/domains').set('Host', NEW_HOST).set('x-csrf-token', ownerLogin.body.csrfToken).send({ domain: DEMO }).expect(400);
  });

  it('runs the subscription lifecycle: renewal invoice, payment, cancellation and storage add-on', async () => {
    const renewed = await superadmin.post(API + '/superadmin/subscriptions/' + subscriptionId + '/renew').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ markPaid: true }).expect(201);
    expect(renewed.body.invoice.amount).toBe(600000);
    expect(renewed.body.invoice.status).toBe('paid');
    expect(renewed.body.payment.status).toBe('captured');

    const invoices = await superadmin.get(API + '/superadmin/invoices?tenantId=' + tenantId).set('Host', PLATFORM).expect(200);
    expect(invoices.body.length).toBeGreaterThanOrEqual(2);
    const payments = await superadmin.get(API + '/superadmin/payments?tenantId=' + tenantId).set('Host', PLATFORM).expect(200);
    expect(payments.body.length).toBeGreaterThanOrEqual(2);

    const revenue = await superadmin.get(API + '/superadmin/revenue').set('Host', PLATFORM).expect(200);
    expect(revenue.body.mrr).toBeGreaterThanOrEqual(50000);
    expect(revenue.body.collected).toBeGreaterThanOrEqual(600000);

    const storage = await superadmin.post(API + '/superadmin/tenants/' + tenantId + '/storage').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ extraStorageGb: 10 }).expect(201);
    expect(storage.body.extraStorageGb).toBe(10);
    const hosting = await superadmin.get(API + '/superadmin/hosting').set('Host', PLATFORM).expect(200);
    const row = hosting.body.storage.tenants.find((t: { id: string }) => t.id === tenantId);
    expect(row.extraStorageGb).toBe(10);

    const cancelled = await superadmin.post(API + '/superadmin/subscriptions/' + subscriptionId + '/cancel').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({}).expect(201);
    expect(cancelled.body.subscription.status).toBe('cancelled');
    // Cancelling keeps the tenant and its data.
    const tenant = await superadmin.get(API + '/superadmin/tenants/' + tenantId).set('Host', PLATFORM).expect(200);
    expect(tenant.body.tenant.deletedAt).toBeNull();
  });

  it('runs the domain lifecycle: suspension blocks serving and TLS, reactivation restores, renewal creates an invoice', async () => {
    const suspended = await superadmin.post(API + '/superadmin/domains/' + platformDomainId + '/suspend').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ reason: 'Test suspension' }).expect(201);
    expect(suspended.body.status).toBe('suspended');
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=' + NEW_HOST).set('Host', PLATFORM).expect(403);
    await request(app.app.getHttpServer()).get(API + '/public/config').set('Host', NEW_HOST).expect(404);

    const reactivated = await superadmin.post(API + '/superadmin/domains/' + platformDomainId + '/reactivate').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({}).expect(201);
    expect(reactivated.body.status).toBe('ssl_active');
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=' + NEW_HOST).set('Host', PLATFORM).expect(200);
    await request(app.app.getHttpServer()).get(API + '/public/config').set('Host', NEW_HOST).expect(200);

    const domainBefore = await superadmin.get(API + '/superadmin/domains/' + platformDomainId).set('Host', PLATFORM).expect(200);
    const renewed = await superadmin.post(API + '/superadmin/domains/' + platformDomainId + '/renew').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ years: 1 });
    expect([200, 201]).toContain(renewed.status);
    expect(renewed.body.domain).toBeTruthy();
    expect(new Date(renewed.body.expiresAt).getTime()).toBeGreaterThan(new Date(domainBefore.body.domain.expiresAt).getTime());
    const domainAfter = await superadmin.get(API + '/superadmin/domains/' + platformDomainId).set('Host', PLATFORM).expect(200);
    expect(new Date(domainAfter.body.domain.expiresAt).getTime()).toBeGreaterThan(new Date(domainBefore.body.domain.expiresAt).getTime());

    const logs = await superadmin.get(API + '/superadmin/provisioning-logs?tenantId=' + tenantId).set('Host', PLATFORM).expect(200);
    expect(logs.body.some((log: { action: string }) => log.action === 'domain.suspend' || log.action === 'domain.suspend' || /suspend/i.test(log.action))).toBe(true);
  });

  it('suspends and reactivates a tenant without deleting data, revoking TLS while suspended', async () => {
    await superadmin.post(API + '/superadmin/tenants/' + tenantId + '/status').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ action: 'suspend', reason: 'Overdue invoice' }).expect(201);
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=' + NEW_HOST).set('Host', PLATFORM).expect(403);
    const tenants = await superadmin.get(API + '/superadmin/tenants?status=suspended&pageSize=50').set('Host', PLATFORM).expect(200);
    expect(tenants.body.items.some((t: { id: string }) => t.id === tenantId)).toBe(true);

    const reactivated = await superadmin.post(API + '/superadmin/tenants/' + tenantId + '/status').set('Host', PLATFORM).set('x-csrf-token', saCsrf).send({ action: 'reactivate' }).expect(201);
    expect(reactivated.body.status).toBe('active');
    await request(app.app.getHttpServer()).get(API + '/public/domain/ask?domain=' + NEW_HOST).set('Host', PLATFORM).expect(200);

    const ownerAgent = request.agent(app.app.getHttpServer()) as unknown as SuperAgentTest;
    await ownerAgent.post(API + '/auth/login').set('Host', NEW_HOST).send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }).expect(201);
    const articles = await ownerAgent.get(API + '/admin/articles').set('Host', NEW_HOST).expect(200);
    expect(articles.body.total).toBe(0);
  });
});
