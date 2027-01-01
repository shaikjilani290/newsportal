# Test report

Run date: 2026-12-26, refreshed 2026-12-27 after the SaaS, domain/SSL, onboarding and
multilingual dashboard work, and refreshed 2027-01-01 after the desktop homepage
redesign (editorial grid, real seed photography, API port override for E2E).
Host: Windows local development, Node v22.23.4, pnpm 10.34.5, PHP 8.3.23,
MySQL 8.4.13 on `127.0.0.1:3310`.

All commands were run from the repository root against the real production builds
and the isolated MySQL test database. Nothing is mocked except external
payment/Google OAuth keys (see `KNOWN_ISSUES.md`).

## Summary

| Gate | Command | Result |
| --- | --- | --- |
| Strict TypeScript | `pnpm typecheck` | **PASS** — 4/4 workspace projects (re-run 2027-01-01) |
| ESLint | `pnpm lint` | **PASS** — 0 errors (1 existing API warning) |
| API regression suites | `pnpm --filter @news/api test` | **PASS** — 7 suites, 54/54 tests (re-run 2027-01-01) |
| API SaaS lifecycle spec (re-run 2026-12-27) | `pnpm --filter @news/api test -- saas-provisioning` | **PASS** — 9/9 tests |
| Web unit tests | `pnpm --filter @news/web test` | **PASS** — 4 files, 18/18 tests (re-run 2027-01-01) |
| Worker unit tests | `pnpm --filter @news/worker test` | **PASS** — 1 suite, 3/3 tests (re-run 2027-01-01) |
| Storage gateway self-checks | `pnpm gateway:test` | **PASS** — 22/22 checks (re-run 2027-01-01) |
| Production builds | `pnpm build` | **PASS** — shared, api, worker, web (web rebuilt 2027-01-01 with `API_INTERNAL_URL=http://127.0.0.1:4010`) |
| Browser E2E | `$env:API_PORT=4010; pnpm --filter @news/web exec playwright test` | **PASS** — 24/24 (13 desktop + 11 mobile, re-run 2027-01-01) |
| Performance budget smoke | `pnpm lighthouse` | **PASS** — 3/3 routes (`/` 244.5KB 892ms, search 44.3KB 227ms, RSS 40.7KB 88ms) |
| Load smoke | `pnpm loadtest` | **PASS** — 261/261 requests, 0 failed |

## API tests

Run by Jest `globalSetup`: migrates and seeds the dedicated `news_portal_test`
database; every artifact root (uploads, tmp, mail, gateway, backups) is redirected
under `.local/test-*`, and the dev database `news_portal` is never touched (verified:
row counts unchanged).

```
Test Suites: 7 passed, 7 total
Tests:       54 passed, 54 total
```

| Suite | Covers |
| --- | --- |
| `api.integration.spec.ts` | tenant resolution by host, public analytics/views, RBAC between tenant admin, reader and platform owner, Google status, CSRF on mutations |
| `api.security.spec.ts` | malformed input, cookie hardening, CSRF rejection, cross-host session isolation, login lockout messaging, health secrecy, Razorpay webhook HMAC + idempotent replay |
| `mobile-experience.spec.ts` | mobile-feed modes/filters/pagination, spot-news display shape + publishing, tenant-branded PWA icon PNG sizes, push VAPID key/validation/cookie-derived userId/unsubscribe, reader mobile preferences validation + enriched bookmarks, article short summary + mobile cover persistence, `.localhost` tenant resolution |
| `url-safety.spec.ts` | shared redirect/URL helpers and schema URL validation for canonical, menu, social, live TV, ads, push, redirects, video |
| `sanitize.spec.ts` | rich-text/page/ad HTML sanitization and strict AdSense loader/push allow-list |
| `rate-limit.spec.ts` | spoofed internal/tenant headers ignored, internal token never exempts auth login, legacy + `/admin/site/*` routes consolidated while preserving URLs, unsafe payload rejection, AdSense/HTML sanitization stored, sanitizer map, scheduled article promotion exactly once |
| `saas-provisioning.spec.ts` | Starter plan seed at ₹500/month and ₹6,000/year, live overview metrics and every Super Admin GET endpoint (including user-row fields), TLS ask 200/403/invalid, full 10-step onboarding, English default + Telugu staff preference across relogin with independent public Telugu, tenant isolation, aliases/DNS/uniqueness, subscription renewal/cancel/storage, domain suspend/reactivate/renew, tenant suspend/reactivate without data deletion |

## Web tests

```
Test Files  4 passed (4)
Tests       18 passed (18)
```

- `src/lib/format.test.ts` — Telugu/English date formatting, reading time, compact
  numbers, slugs and article URLs.
- `src/lib/auth-redirect.test.ts` — `postLoginPath` restricts `next` to each role's
  console, rejects open redirects and protocol-relative/backslash/scheme inputs.
- `src/lib/mobile-prefs.test.ts` — mobile preference defaults/normalization, per-tenant
  storage keys, bookmark toggle, Telugu/English title and short-summary selection,
  feed query building, mobile cover + srcSet selection, theme resolution and reading
  time labels.
- `src/lib/i18n/dictionary.test.ts` — English and Telugu dictionaries have the same
  keys, placeholder-consistent interpolation and non-empty values.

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
24 passed
```

The mobile project (`Pixel 7`) runs on `http://localhost:3000` because Chromium treats
loopback as a secure context, enabling real service-worker registration, cache
inspection and offline navigation tests. Playwright starts the servers with
`DEV_DEFAULT_TENANT=demo`, which maps loopback to the demo publication only when that
env var is explicitly set. The API readiness probe honours `API_PORT` (default `4000`);
on this machine port 4000 belonged to another project, so the run above used `API_PORT=4010`.

| Spec | Desktop | Mobile |
| --- | --- | --- |
| Home publication, headlines, readable article | PASS | PASS |
| Search, category and e-paper routes server-render | PASS | PASS |
| Tenant-branded PWA manifest + service worker | PASS | PASS |
| Branded 404, no stack trace | PASS | PASS |
| Staff sign-in, analytics chart, e-paper tools | PASS | — |
| Tenant dashboard opens in English; Telugu switch persists on reload and logout/login | PASS | — |
| Super Admin pages render in English only (overview, onboarding, domains, users) | PASS | — |
| Anonymous visitor redirected from console | PASS | — |
| Platform owner cross-tenant analytics and tenants | PASS | — |
| Reader cannot open `/admin` | PASS | — |
| Tenant admin cannot open `/superadmin` | PASS | — |
| External `next` ignored; returns to role console | PASS | — |
| API proxy strips spoofed internal/tenant/host headers | PASS | — |
| Forged access cookie never renders console shell | PASS | — |
| Platform host gates `/superadmin` at login | PASS | — |
| Mobile swipe deck: tabs, next-story control, list toggle, language toggle, shell metrics | — | PASS |
| Mobile section + local feeds filter through the mobile API | — | PASS |
| Article mobile tools save locally; bookmarks page persists + removes offline | — | PASS |
| Profile preferences (language/theme/view) persist; install panel renders | — | PASS |
| Signed-in reader syncs preferences + server bookmarks; sign out clears session | — | PASS |
| Manifest + tenant icon + SW offline shell (`/` cached, inline fallback) | — | PASS |
| Spot news renders short updates with mobile layout | — | PASS |

Screenshots were regenerated from the production build on 2026-12-27 into
`docs/screenshots/` (37 captures): public site desktop/mobile (home, article,
e-paper, spot news, login, mobile categories/local/bookmarks/profile), tenant
dashboard in English (dashboard, articles, analytics, e-paper, settings/domains)
and in Telugu (dashboard, analytics), and 18 Super Admin pages in English
(overview, onboarding, tenants, domains, SSL, plans, subscriptions, invoices,
payments, revenue, hosting, users, notifications, settings, jobs, audit,
analytics, system).

## Performance

`pnpm lighthouse` (route budget smoke test, after warmup):

```
PASS /               143.5KB 149ms
PASS /search?q=news   36.8KB  79ms
PASS /rss.xml          7.5KB  38ms
[perf] all budgets passed
```

Budgets are 450 KB/900 ms for home, 350 KB/1200 ms for search, 200 KB/900 ms for RSS.

`pnpm loadtest` against `http://demo.localtest.me:3000` with 20 concurrent workers for
15 seconds on the production build:

```json
{ "requests": 261, "ok": 261, "failed": 0, "rps": 17.4, "avgMs": 1152.6, "p95Ms": 2062.5, "p99Ms": 3215.9, "mbReceived": 30.16 }
```

These figures come from a Windows laptop running MySQL, the API and the web server at
the same time and are not a capacity guarantee. Repeat on the production VPS after
warmup for real numbers.

## Build

```
packages/shared  PASS
apps/api         PASS
apps/worker      PASS
apps/web         PASS (Next.js production build, middleware included)
```

## Desktop homepage redesign verification (2027-01-01)

- Layout measured in Chromium against the running production build (`demo` tenant,
  English preference) at 1440×1000 and 1920×1000: no horizontal overflow
  (`scrollWidth === viewport`), grid columns `54fr / 25fr / 19fr` → 745 / 345 / 262 px
  at 1440, hero `aspect-ratio 1.65` (1.648), supporting media `2.95:1`,
  Around-you cards 3 × 451 px with `2.75:1` media, 3px ink rule above the section.
- Content is dynamic: hero, supporting stories, Brief items and Around-you cards are
  selected per-request from `/public/home` and the published feed, de-duplicated by ID.
- Seed photography: 25 Wikimedia Commons images in `apps/api/seed-assets/` (with
  `SOURCES.md` / `sources.json`); after re-seeding the home page renders only
  `demo/photo-*` covers (0 legacy placeholders).
- Before/after captures: `docs/screenshots/review/before-desktop-1440.png`,
  `before-desktop-1920.png`, `after-desktop-1440.png`, `after-desktop-1440-en.png`,
  `after-desktop-1920.png`, `after-desktop-1920-en.png` (`apps/web/home-shots.mjs`,
  `SHOT_TAG=after SHOT_LANG=en`).

## Manual verification not covered by automated tests (Ubuntu VPS only)

- `sudo nginx -t`, systemd reboot recovery and `ufw status` on the target host.
- `sudo caddy validate`, Caddy On-Demand TLS issuance for a real custom domain and
  certificate renewal (local runs use the `manual`/simulated path without a public
  ACME challenge). The `/api/public/domain/ask` decision logic is covered by tests.
- Validation of the PHP-FPM gateway pool and a live signed upload through Nginx.
- Production env boot with real secrets.
- Live Google OAuth consent round-trip (requires a real Google client).
- Live Razorpay checkout and webhook delivery (requires live keys); the mock/test path
  and signature handling are covered.
- SMTP delivery (log driver locally).
- Real cPanel deployment of the gateway ZIP.
- Push delivery to a real browser (requires VAPID keys and permission).

See `RUNBOOK.md` for the exact operator steps and remaining credentials.
