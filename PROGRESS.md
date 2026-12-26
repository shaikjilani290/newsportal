# PROGRESS

Living status for the Telugu/English multi-tenant news portal. Read this first
when resuming work: every phase lists what is done, what is partial and the exact
next command to run.

Last updated: 2026-12-26 (local build, Windows, MySQL 8.4 on 127.0.0.1:3310).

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

## Verification (2026-12-26)

`pnpm typecheck`, `pnpm lint`, `pnpm test` (API 31, web 7, worker 3), `pnpm build`,
`pnpm gateway:test` (22), `pnpm e2e` (17), `pnpm lighthouse` (3/3) and `pnpm loadtest`
(528/528 OK) all pass. Details: `TEST_REPORT.md` and `RELEASE_READINESS.md`. Screenshots
are in `docs/screenshots/`.

## Known local environment

- Node v22.23.4, pnpm 10.34.5, PHP 8.3.23 (no curl extension, tests use streams).
- MySQL 8.4.13 datadir at `.local/mysql-data`, port 3310, user `newsportal`.
- Tenants: `demo` (primary domain `demo.localtest.me`).
- Seed accounts: `super@platform.local / SuperAdmin#2026`,
  `admin@demo.test / DemoAdmin#2026`, `reader@demo.test / Reader#2026`.