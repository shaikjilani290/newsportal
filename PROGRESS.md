# PROGRESS

Living status for the Telugu/English multi-tenant news portal. Read this first
when resuming work: every phase lists what is done, what is partial and the exact
next command to run.

Last updated: 2026-12-27 (local build, Windows, MySQL 8.4 on 127.0.0.1:3310).

## How to resume

1. `Read PROGRESS.md` (this file), then `KNOWN_ISSUES.md` and `DECISIONS.md`.
2. Boot local services: MySQL on port 3310, then `pnpm dev` (api + web + worker + gateway).
3. Re-seed sample data with `pnpm seed` if the database was reset.
4. Continue at the first unchecked box in "Remaining work".

## Phase checklist

| Phase | Area | State |
| --- | --- | --- |
| 0 | Monorepo scaffold, envs, tooling, MySQL | done |
| 1 | Multitenancy, auth, RBAC, audit | done |
| 2 | Content: categories, districts, articles, tags, menus, pages | done |
| 3 | Media pipeline (sharp variants, focal point) | done |
| 4 | Spot news + breaking ticker + push notifications | done |
| 5 | E-paper (PDF ingest, worker render, reader, clips) | done (clips partial) |
| 6 | Public web: home, category, article, search, RSS, PWA | done |
| 7 | Tenant admin console | done |
| 8 | Super admin platform console | done |
| 9 | Reader accounts, premium subscriptions, invoices | done |
| 10 | Storage gateway (cPanel PHP) + drivers | done |
| 11 | Deployment, backups, ops docs | done (operator deploy pending) |
| 12 | Automated test suite (unit/integration/E2E/load) | done |
| 13 | SaaS lifecycle, domains/SSL automation, 10-step onboarding, monitoring | done |
| 14 | Independent languages (English Super Admin, English-default/Telugu dashboard) | done |

## Completed work (detail)

- **Scaffold**: pnpm workspace with `apps/web` (Next.js 14 App Router), `apps/api`
  (NestJS 10 + TypeORM + MySQL 8.4), `apps/worker` (standalone job poller),
  `packages/shared` (zod schemas, RBAC, constants), `tools/storage-gateway` (PHP 8.2+).
- **Tenancy**: host based resolution (port stripped, `*.localtest.me` supported,
  trusted `x-tenant-slug` only with `x-internal-token`), AsyncLocalStorage request
  context, tenant-scoped repositories, platform host for the super admin console.
- **Auth**: JWT access/refresh in httpOnly cookies (`tn_at`, `tn_rt`), CSRF cookie
  `tn_csrf` enforced on cookie-authenticated mutations, argon2id hashes, staff TOTP,
  reader OTP login, lockout after repeated failures, audit trail.
- **Content**: articles with TE/EN bodies (TipTap HTML sanitised server side), slug
  generation, scheduling, breaking flag, categories, districts, tags, menus, static
  pages, homepage blocks, comments with moderation.
- **Media**: upload with sharp -> WebP variants 320/640/1024/1600, EXIF stripped,
  focal point stored, alt/caption/credit metadata.
- **Spot news**: short headline cards, auto expiry, feed on the public site.
- **E-paper**: PDF upload -> `epaper.process` job renders pages with `mupdf` (WASM),
  sharp produces thumb/medium/high WebP, page rows written, edition marked ready,
  ISR tags revalidated. Reader with zoom, page navigation, dated editions.
- **Public site**: home with blocks + breaking ticker + popular, category and district
  pages, article detail with related/read-next, search (MySQL FULLTEXT ngram with
  `LIKE` fallback), RSS, dynamic per-tenant manifest + service worker, offline page,
  web push subscribe endpoint.
- **Tenant admin**: dashboard, articles (TipTap editor, preview, publish flow), spot
  news, e-paper upload manager, media library, comments moderation, categories and
  districts, pages and menu builder, ads manager, push campaigns, staff, subscriptions
  and payments, settings.
- **Super admin**: dark platform console at `/superadmin` with overview metrics
  (tenants, MRR, readers, queue, storage, audit), tenant list with create / plan
  change / suspend / reactivate / soft delete / impersonation, plans editor, job
  queue with retry, audit log viewer, system health panel.
- **Reader commerce**: `/subscribe` page with monthly/quarterly/yearly plans, Razorpay
  checkout with mock mode fallback, HMAC signature verification (order + webhook,
  raw body captured in express), idempotent webhook handling, subscription activation,
  GST invoice row, worker `invoice.generate` renders the PDF via `pdf-lib`.
- **Storage gateway**: single-file PHP endpoint for cPanel with HMAC-SHA256 signed
  upload/delete/exists/list/usage/copy/move, signed download tokens, nonce replay
  cache, traversal protection, public `/media` serve with private key blocking.
  22 self-checks in `tools/storage-gateway/tests/gateway.test.php` pass on PHP 8.3.

## SaaS, domains/SSL and multilingual dashboards (2026-12-27)

- [x] Multiple domains/aliases per tenant with primary selection, global uniqueness,
  platform subdomain, ownership verification, DNS instructions, auto SSL state,
  host resolution, suspend/reactivate, expiry tracking and provisioning logs.
- [x] Caddy On-Demand TLS authorization endpoint `GET /api/public/domain/ask` (200 only
  for verified, active, non-suspended, non-expired domains of active/trial tenants),
  `PROVISIONING_MODE=caddy_ondemand|manual`, retries, audit logs, rollback.
- [x] Super Admin console fully English and independent of tenant language.
- [x] Tenant dashboard defaults to English with an English/తెలుగు switcher driven by
  centralized dictionaries; preference persists across logout/login; articles are
  never changed by a UI language switch.
- [x] Independent languages: Super Admin (fixed English), staff dashboard preference,
  public site default, reader preference and article content language.
- [x] Subscription lifecycle: Starter plan (₹500/month, ₹6,000/year, domain on annual
  billing), trial, limits, features, extra storage, upgrades/downgrades, coupons,
  invoices/payments, expiry/grace, suspend/reactivate; tenant data is never deleted.
- [x] 10-step onboarding wizard and live monitoring metrics in Super Admin.
- [x] Tests: `saas-provisioning.spec.ts` (9 tests), `dictionary.test.ts`, rewritten
  admin E2E, full E2E 24/24, screenshots regenerated (37).
- [x] Caddyfile, RUNBOOK, README, infra README and env examples updated for Caddy
  on-demand TLS and the new variables.

## Remaining work (in order)

All product code, tests, deployment assets, gateway packaging and documentation are
complete. The only remaining work is operator-owned production go-live, which cannot be
executed from this repository without external credentials and DNS/cPanel access.

- [x] `scripts/` folder: `setup-local.ts`, `reset-local.ts`, `start-gateway.mjs`,
  `package-gateway.mjs`, `lighthouse-check.ts`, `loadtest.mjs`.
- [x] E-paper clip share: reader-side clip tool + public clip page.
- [x] Analytics endpoints and dashboards (public pageviews, tenant admin, super admin).
- [x] Google OAuth login code path (disabled and documented when env is unset).
- [x] PWA icons (192/512/maskable PNG generated locally).
- [x] Test suite: API integration/security, web unit, worker unit, Playwright E2E,
  gateway self-checks, load and performance smoke tests.
- [x] Deployment assets: Caddyfile, systemd units, MySQL/Redis setup, backup and restore
  scripts, release checklist.
- [x] Gateway packaging zip for cPanel upload.
- [x] Screenshots in `docs/screenshots` referenced from README.

### Manual production go-live (operator)

These are documented step-by-step in `RUNBOOK.md` and cannot be automated from code:

- [ ] Provide a Google OAuth client ID/secret and set the authorized callback.
- [ ] Provide live Razorpay keys + webhook secret and complete a live test capture.
- [ ] Provide SMTP credentials and send a test invoice/newsletter.
- [ ] Create DNS records for platform/tenant/media hosts and issue TLS certificates.
- [ ] Upload the gateway ZIP to cPanel, set its secret and IP allow-list.
- [ ] Replace all seed passwords/secrets and remove demo tenant data.
- [ ] Schedule off-host backups and rehearse one restore.
- [ ] Repeat the load test on production hardware after warmup.

## Hardening pass (2026-12-26)

All items below are complete and locally verified; `RELEASE_READINESS.md` holds the
per-area verdicts and the operator checks still pending on Ubuntu.

- [x] Test DB isolation: `news_portal_test` migrated/seeded by Jest global setup,
  artifact roots under `.local/test-*`, dev DB untouched; `.env.test.example`.
- [x] Server-side console authorization (`/admin`, `/superadmin`), internal-header
  stripping in Next middleware, expired-cookie silent refresh, open-redirect-safe
  role-scoped login redirects.
- [x] Content sanitization for rich text, static pages, ad HTML and strict AdSense
  snippet validation.
- [x] Production env assertions (placeholder/weak secrets, `COOKIE_SECURE`), loopback
  `API_HOST`, untrusted tenant-override removal, rate-limit exemption narrowed.
- [x] Retired ISR revalidation; added minute scheduled-publish sweep (exactly-once
  promotion of due scheduled articles).
- [x] Duplicate `/admin/pages|menus|ads` routes consolidated onto the site controller
  with legacy URLs preserved.
- [x] Dependency cleanup (`next-intl`, `@nestjs/config`, API `adm-zip`/`pdf-lib`,
  worker `@news/api`/`typeorm`, root `wait-on`) and refreshed lockfile.
- [x] Ubuntu deployment assets: Nginx + Certbot, PHP-FPM pool, `.env.production.example`,
  `infra/firewall.sh`, `infra/rollback.sh`, systemd `Restart=always`/boot recovery.
- [x] Regression suites: shared URL/schema tests, web redirect tests, sanitizer tests,
  rate-limit/route/scheduled-publish tests, browser console-boundary E2E.
- [x] Full gates re-run and screenshots refreshed from the production build.

## Verification (2026-12-27)

Final state after the SaaS/multilingual work: `pnpm typecheck` passes, API tests
7 suites / 54 tests pass (including `saas-provisioning.spec.ts` 9/9 re-run after the
user-list fix), web unit tests 4 files / 18 tests, worker 3/3, `pnpm gateway:test`
22 checks, web production build passes, Playwright E2E 24/24 (desktop + mobile), and
37 screenshots regenerated from the production build. Evidence: `TEST_REPORT.md` and
`docs/screenshots/`.

## Known local environment

- Node v22.23.4, pnpm 10.34.5, PHP 8.3.23 (no curl extension, tests use streams).
- MySQL 8.4.13 datadir at `.local/mysql-data`, port 3310, user `newsportal`.
- Tenants: `demo` (primary domain `demo.localtest.me`).
- Seed accounts: `super@platform.local / SuperAdmin#2026`,
  `admin@demo.test / DemoAdmin#2026`, `reader@demo.test / Reader#2026`.