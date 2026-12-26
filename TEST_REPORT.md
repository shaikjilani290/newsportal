# Test report

Run date: 2026-12-26
Host: Windows local development, Node v22.23.4, pnpm 10.34.5, PHP 8.3.23,
MySQL 8.4.13 on `127.0.0.1:3310`.

All commands were run from the repository root against the real production builds
and the isolated MySQL test database. Nothing is mocked except external
payment/Google OAuth keys (see `KNOWN_ISSUES.md`).

## Summary

| Gate | Command | Result |
| --- | --- | --- |
| Strict TypeScript | `pnpm typecheck` | **PASS** — 4/4 workspace projects |
| ESLint | `pnpm lint` | **PASS** — 0 errors, 0 warnings |
| API + shared regression suites | `pnpm --filter @news/api test` | **PASS** — 5 suites, 31/31 tests |
| Web unit tests | `pnpm --filter @news/web test` | **PASS** — 2 files, 7/7 tests |
| Worker unit tests | `pnpm --filter @news/worker test` | **PASS** — 1 suite, 3/3 tests |
| Storage gateway self-checks | `pnpm gateway:test` | **PASS** — 22/22 checks |
| Production builds | `pnpm build` | **PASS** — shared, api, worker, web |
| Browser E2E | `pnpm --filter @news/web exec playwright test` | **PASS** — 17/17 (desktop + mobile) |
| Performance budget smoke | `pnpm lighthouse` | **PASS** — 3/3 routes |
| Load smoke | `pnpm loadtest` | **PASS** — 528/528 requests, 0 failed |

## API tests

Run by Jest `globalSetup`: migrates and seeds the dedicated `news_portal_test`
database; every artifact root (uploads, tmp, mail, gateway, backups) is redirected
under `.local/test-*`, and the dev database `news_portal` is never touched (verified:
row counts unchanged).

```
Test Suites: 5 passed, 5 total
Tests:       31 passed, 31 total
```

| Suite | Covers |
| --- | --- |
| `api.integration.spec.ts` | tenant resolution by host, public analytics/views, RBAC between tenant admin, reader and platform owner, Google status, CSRF on mutations |
| `api.security.spec.ts` | malformed input, cookie hardening, CSRF rejection, cross-host session isolation, login lockout messaging, health secrecy, Razorpay webhook HMAC + idempotent replay |
| `url-safety.spec.ts` | shared redirect/URL helpers and schema URL validation for canonical, menu, social, live TV, ads, push, redirects, video |
| `sanitize.spec.ts` | rich-text/page/ad HTML sanitization and strict AdSense loader/push allow-list |
| `rate-limit.spec.ts` | spoofed internal/tenant headers ignored, internal token never exempts auth login, legacy + `/admin/site/*` routes consolidated while preserving URLs, unsafe payload rejection, AdSense/HTML sanitization stored, sanitizer map, scheduled article promotion exactly once |

## Web tests

```
Test Files  2 passed (2)
Tests       7 passed (7)
```

- `src/lib/format.test.ts` — Telugu/English date formatting, reading time, compact
  numbers, slugs and article URLs.
- `src/lib/auth-redirect.test.ts` — `postLoginPath` restricts `next` to each role's
  console, rejects open redirects and protocol-relative/backslash/scheme inputs.

## Worker tests

```
Test Suites: 1 passed, 1 total
Tests:       3 passed, 3 total
```

Invoice formatting: Telugu glyphs stripped from WinAnsi text with fallback, paise
formatting, timezone-aware date.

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

## Browser E2E

`pnpm --filter @news/web exec playwright test` runs against the production Next.js
server (`next start`) and NestJS API (`start:prod`).

```
17 passed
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
| Reader cannot open `/admin` | PASS | — |
| Tenant admin cannot open `/superadmin` | PASS | — |
| External `next` ignored; returns to role console | PASS | — |
| API proxy strips spoofed internal/tenant/host headers | PASS | — |
| Forged access cookie never renders console shell | PASS | — |
| Platform host gates `/superadmin` at login | PASS | — |

Screenshots were regenerated from the production build into `docs/screenshots/`
(11 captures: home desktop/mobile, article, e-paper, spot news, login, tenant
dashboard/analytics/e-paper manager, platform overview/tenants).

## Performance

`pnpm lighthouse` (route budget smoke test, after warmup):

```
PASS /               132.0KB 113ms
PASS /search?q=news   31.8KB  82ms
PASS /rss.xml          7.5KB  43ms
[perf] all budgets passed
```

Budgets are 450 KB/900 ms for home, 350 KB/1200 ms for search, 200 KB/900 ms for RSS.

`pnpm loadtest` against `http://demo.localtest.me:3000` with 20 concurrent workers for
15 seconds on the production build:

```json
{ "requests": 528, "ok": 528, "failed": 0, "rps": 35.2, "avgMs": 569.3, "p95Ms": 928.5, "p99Ms": 1776.2, "mbReceived": 30.4 }
```

These figures come from a Windows laptop and are not a capacity guarantee. Repeat on
the production VPS after warmup for real numbers.

## Build

```
packages/shared  PASS
apps/api         PASS
apps/worker      PASS
apps/web         PASS (Next.js production build, middleware included)
```

## Manual verification not covered by automated tests (Ubuntu VPS only)

- `sudo nginx -t`, systemd reboot recovery and `ufw status` on the target host.
- `sudo certbot --nginx` issuance/renewal and DNS A/AAAA records.
- Validation of the PHP-FPM gateway pool and a live signed upload through Nginx.
- Production env boot with real secrets.
- Live Google OAuth consent round-trip (requires a real Google client).
- Live Razorpay checkout and webhook delivery (requires live keys); the mock/test path
  and signature handling are covered.
- SMTP delivery (log driver locally).
- Real cPanel deployment of the gateway ZIP.
- Push delivery to a real browser (requires VAPID keys and permission).

See `RUNBOOK.md` for the exact operator steps and remaining credentials.
