# Test report

Run date: 2026-12-03
Host: Windows local development, Node v22.23.4, pnpm 10.34.5, PHP 8.3.23,
MySQL 8.4.13 on `127.0.0.1:3310`.

All commands were run from the repository root against a live API, Next.js dev server,
worker, local storage gateway and seeded MySQL databases. Nothing is mocked except
external payment/Google OAuth keys (see `KNOWN_ISSUES.md`).

## Summary

| Gate | Command | Result |
| --- | --- | --- |
| Strict TypeScript | `pnpm typecheck` | **PASS** — 4/4 workspace projects |
| ESLint | `pnpm lint` | **PASS** — 0 errors, 0 warnings |
| API integration/security | `pnpm test` | **PASS** — 2 suites, 16/16 tests |
| Web unit tests | `pnpm test` | **PASS** — 1 file, 4/4 tests |
| Storage gateway self-checks | `php tools/storage-gateway/tests/gateway.test.php` | **PASS** — 22/22 checks |
| Production builds | `pnpm build` | **PASS** — shared, api, worker, web |
| Browser E2E | `pnpm e2e` | **PASS** — 11/11 (desktop + mobile) |
| Performance budget smoke | `pnpm lighthouse` | **PASS** — 3/3 routes |
| Load smoke | `pnpm loadtest` | **PASS** — 0 failed requests, 109 requests |

## API tests

`apps/api/test/api.integration.spec.ts` and `api.security.spec.ts` run against the real
MySQL test database.

```
Test Suites: 2 passed, 2 total
Tests:       16 passed, 16 total
```

Coverage includes:

- tenant resolution by host, `www.` normalisation, unknown host 404;
- tenant isolation for articles, categories, media, comments, subscribers;
- staff login/refresh/logout, reader OTP, lockout, CSRF enforcement;
- RBAC for tenant admin vs reader vs platform owner;
- article create/update/publish/schedule and public read surface;
- spot news, e-paper pages/editions and media metadata;
- platform provisioning, tenant status/plan changes and impersonation;
- Razorpay webhook signature and idempotent capture path;
- health, audit and job queue endpoints.

## Web tests

```
Test Files  1 passed (1)
Tests       4 passed (4)
```

`src/lib/format.test.ts` covers Telugu/English date formatting, reading time,
click-count compact notation (`వా`, `వే`, `ల`, `కో`), slugs and article URLs.

## Storage gateway tests

```
PASS health
PASS signed upload
PASS upload without signature is rejected
PASS invalid signature is rejected
PASS nonce replay is rejected
PASS public read of media
PASS public read sets immutable cache
PASS public read of premium key is blocked
PASS signed download works
PASS signed download is private
PASS expired token is rejected
PASS tampered token is rejected
PASS exists returns 200
PASS exists returns 404 for missing
PASS list returns uploaded objects
PASS usage counts tenant bytes
PASS path traversal is blocked
PASS copy works
PASS move works
PASS delete works
PASS deleted object is gone
PASS oversized upload rejected
ALL PASSED (22 checks)
```

The gateway tests use PHP streams and do not require the cURL extension.

## Browser E2E

`pnpm --filter @news/web exec playwright test` with `desktop-chromium` and
`mobile-chromium` projects.

```
11 passed
```

| Spec | Desktop | Mobile |
| --- | --- | --- |
| Home publication, headlines, readable article | PASS | PASS |
| Search, category and e-paper routes server-render | PASS | PASS |
| Tenant-branded PWA manifest + service worker | PASS | PASS |
| Branded 404, no stack trace | PASS | PASS |
| Staff sign-in, analytics chart, e-paper tools | PASS | — |
| Anonymous visitor redirected from console | PASS | — |
| Platform owner cross-tenant analytics and tenants | PASS | — |

Screenshots generated from these flows live in `docs/screenshots/` (11 desktop/mobile
captures, including home, article, e-paper, spot news, login, tenant dashboard/analytics
and platform overview/tenants).

## Performance

`pnpm lighthouse` (route budget smoke test, after warmup):

```
PASS /               130.1KB 297ms
PASS /search?q=news   34.2KB 181ms
PASS /rss.xml          7.5KB 112ms
[perf] all budgets passed
```

Budgets are 450 KB/900 ms for home, 350 KB/1200 ms for search, 200 KB/900 ms for RSS.

`pnpm loadtest` against `http://demo.localtest.me:3000` with 20 concurrent workers for
15 seconds:

```json
{ "requests": 109, "failed": 0, "p95Ms": 5042.7, "p99Ms": 6059.1, "mbReceived": 5.68 }
```

The load figures come from a Windows dev server with on-demand compilation and are not a
production capacity guarantee. They confirm the smoke path handles concurrent reads with
no failed requests. Repeat on the production VPS after warmup for real capacity numbers.

## Build

```
packages/shared  PASS
apps/api         PASS
apps/worker      PASS
apps/web         PASS (Next.js production build, middleware included)
```

## Manual verification not covered by automated tests

- Live Google OAuth consent round-trip (requires a real Google client).
- Live Razorpay checkout and webhook delivery (requires live keys); the mock/test path
  and signature handling are covered.
- SMTP delivery (log driver locally).
- Real cPanel deployment of the gateway ZIP and DNS/TLS issuance.
- Push delivery to a real browser (requires VAPID keys and permission).

See `RUNBOOK.md` for the exact operator steps and remaining credentials.
