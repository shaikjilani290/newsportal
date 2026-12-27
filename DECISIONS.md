# Architecture decisions

This file records the choices that shape the codebase and the reasons behind them.
When changing one of these decisions, update this file in the same commit.

## ADR-001 — pnpm workspace monorepo

**Decision:** Keep API, web, worker, shared contracts and the PHP gateway in one
repository with pnpm workspaces.

**Why:** Tenant provisioning touches database entities, shared validation, the API and
the admin UI together. A single lockfile and TypeScript path aliases keep these in sync
and make a reproducible native build straightforward.

**Trade-off:** A monorepo couples release timing. This is acceptable for a single
product with one deploy target; packages are still independently runnable and buildable.

## ADR-002 — MySQL 8 + TypeORM, InnoDB, utf8mb4

**Decision:** MySQL 8.4 is the only supported primary database in this iteration.

**Why:** Shared cPanel hosting commonly offers MySQL/MariaDB; utf8mb4 with the ngram
FULLTEXT parser provides usable Telugu search without another service. TypeORM gives
migrations and repositories while allowing targeted raw SQL for analytics.

**Trade-off:** No PostgreSQL features (JSONB operators, partial indexes) are used. Search
is abstracted behind a driver so Meilisearch can be enabled later.

## ADR-003 — Host-based tenancy, not path-based

**Decision:** The tenant is resolved from the request Host header, with optional verified
custom domains. The platform console lives on its own host.

**Why:** News brands need their own domain and clean URLs. Host-based resolution keeps a
single Next.js app and avoids duplicating the tenant slug in every route. The resolver
treats `x-forwarded-host` as authoritative when present and normalises `www.`, ports and
trailing dots.

**Trade-off:** Local development needs wildcard DNS (`*.localtest.me`). The Next.js
same-origin `/api` proxy preserves the browser Host header because Next rewrites would
otherwise replace it with the API upstream host.

## ADR-004 — AsyncLocalStorage tenant context + explicit tenant filters

**Decision:** A Nest middleware resolves the tenant and runs the request inside
AsyncLocalStorage. Repositories are tenant-scoped, and raw SQL includes `tenant_id`
explicitly.

**Why:** Passing `tenantId` through every service method is error-prone; ambient context
is concise and auditable. Keeping an explicit filter in raw SQL prevents accidental
cross-tenant reads when bypassing repositories.

**Trade-off:** Code that escapes the request context (cron jobs, queue handlers) must
create a context explicitly. The worker does this when it loads a job's tenant.

## ADR-005 — JWT cookies plus CSRF double-submit

**Decision:** Access and refresh tokens are httpOnly, SameSite=Lax cookies
(`tn_at`/`tn_rt`). Mutating cookie-authenticated requests require an
`x-csrf-token` header matching the readable `tn_csrf` cookie. Bearer-token callers are
exempt because browsers do not attach bearer headers automatically.

**Why:** httpOnly cookies prevent token theft via XSS; the double-submit token blocks
cross-site form posts without server-side session storage. Refresh tokens are hashed at
rest so a database leak cannot be replayed.

**Trade-off:** A stolen access token is valid until its short TTL. Production should keep
`JWT_ACCESS_TTL` short and serve every host over HTTPS with `COOKIE_SECURE=true`.

## ADR-006 — MySQL-backed queue by default, BullMQ optional

**Decision:** The worker polls a `jobs` table with row locking and exponential backoff.
BullMQ is available through `QUEUE_DRIVER=bullmq` when Redis exists.

**Why:** The platform must run on a single VPS without Docker or Redis. A database queue
is operationally simple, transactional with application data, and observable in the super
admin console. Redis can be added later without changing job payloads.

**Trade-off:** Polling has latency (`WORKER_POLL_MS`) and puts light load on MySQL. At
higher volume, BullMQ is the intended upgrade path.

## ADR-007 — E-paper rendering in the worker with mupdf + sharp

**Decision:** PDF pages are rasterised by `mupdf` (WASM) in the worker, then sharp emits
thumb/medium/high WebP variants. PDFs are never rendered in the API request path.

**Why:** Rendering is CPU- and memory-heavy; isolating it keeps API latency predictable.
WASM avoids native Ghostscript/Poppler installation on shared hosts. Ghostscript and
pdftoppm remain configurable fallbacks for complex PDFs.

**Trade-off:** Very large PDFs need worker memory tuning. Rendering is eventually
consistent: an edition becomes `ready` only after all pages are stored.

## ADR-008 — Storage driver abstraction with a PHP cPanel gateway

**Decision:** Media flows through a storage driver interface: `local` for development,
`gateway` for cPanel, with an S3 driver reserved.

**Why:** Many Indian newsrooms already pay for shared cPanel hosting with large disks.
A single-file PHP endpoint with HMAC signatures, nonce replay protection and signed
downloads lets those customers keep their existing hosting. The local driver makes the
same code path work without cPanel.

**Trade-off:** The gateway is a separate runtime (PHP) and must be kept in sync with the
API contract. Its self-test suite and packaging script are part of the repo.

## ADR-009 — Server-first Next.js, minimal client JavaScript

**Decision:** Public pages are React Server Components with ISR; only interactive widgets
(ticker, reader actions, forms, admin editors) are client components.

**Why:** News pages are read far more than written. Server rendering keeps the first
paint fast on low-end Android devices, and ISR makes homepage/category/article traffic
cheap while the API revalidates tags on publish.

**Trade-off:** Some UI state (e.g. live search suggestions) requires explicit client
components and API calls. The build budget is checked by `pnpm lighthouse`.

## ADR-010 — Razorpay with a mock-mode fallback

**Decision:** Subscriptions use Razorpay orders and a signed webhook. If keys are absent
or `RAZORPAY_MODE=mock`, a deterministic mock checkout completes locally, and webhook
handling is idempotent by event ID.

**Why:** The full payment path must be testable end-to-end without live payment
credentials. Idempotency protects against Razorpay retries and duplicate captures.

**Trade-off:** Mock payments must never be enabled in production. Keys live only in
environment variables and are never returned to the browser.

## ADR-011 — No Docker in the supported deployment

**Decision:** Production runs directly on a VPS with systemd and Caddy.

**Why:** The customer constraint is a native, Docker-free deployment. It also keeps the
host footprint small and makes MySQL, backups and log access conventional for a small
operations team.

**Trade-off:** Environment drift is handled by documented setup, systemd units and the
runbook rather than an image. CI should run a clean-host smoke test when available.

## ADR-012 — Dynamic server rendering; ISR revalidation retired

**Decision:** Public pages are force-dynamic and server API calls use `cache: 'no-store'`.
The article publish path no longer calls a web revalidate endpoint; `RevalidateService`
is a no-op and legacy `revalidate` queue jobs complete as skipped.

**Why:** Revalidation depended on a shared secret over a webhook and left pages stale
whenever the web tier was unreachable. Rendering on demand with direct API reads keeps
published edits and scheduled articles correct with a single source of truth.

**Trade-off:** Every public view hits the API, so latency follows the API and database.
The performance smoke budgets cover the server render path; adding a CDN in front would
be the later optimization without reintroducing stale tag invalidation.

## ADR-013 — Server-side console authorization and safe internal headers

**Decision:** Next.js middleware strips browser-supplied internal/tenant/proxy headers
before proxying `/api/*` and `/media/*` and gates `/admin` and `/superadmin`. The console
layouts verify the session and role server-side via `/api/auth/me`, rendering a silent
refresh component on expired access cookies. Post-login navigation is role-scoped and
validated as a same-origin relative path.

**Why:** Client-only guards and trusted headers let a forged cookie or header render the
console shell or steer tenant/platform context. Server verification prevents HTML from
being produced for the wrong role, and the shared URL helper closes open-redirect and
`return_to` abuse.

**Trade-off:** The layouts depend on a fast internal API call, and `/admin` requests
cost one `/auth/me` round trip. `tn_csrf` cookie lifetime caps how long a returning user
can rely on the silent refresh before being sent to login again.

## ADR-014 — Production environment assertions

**Decision:** `loadEnv()` validates all configuration with zod and `assertProductionSafety`
rejects placeholder or weak secrets, known development database passwords and
`COOKIE_SECURE=false` in production. The API binds to `API_HOST` (default loopback).

**Why:** Misconfigured production deployments fail closed at startup rather than serving
traffic with predictable secrets. Binding loopback ensures the reverse proxy is the only
public entry point.

**Trade-off:** Every new deployment must generate unique secrets before first boot;
missing placeholders stop the service with a clear error instead of silently starting.

## ADR-015 — Worker queue and storage safety boundaries

**Decision:** Auth, OTP, reader, tips and comments routes remain rate-limited even for
callers presenting the internal token. Admin content routes are consolidated on
`SiteController` with both `admin/site` and legacy `admin` prefixes while preserving
existing URLs.

**Why:** Internal tokens identify the web server as a caller, not an exemption from
brute-force protection on credential endpoints. Consolidating routes removes drift
between duplicate page/menu/ad handlers without breaking existing admin links.

**Trade-off:** Trusted server-to-server bursts on sensitive routes now count against the
per-IP sensitive bucket; the web server should not proxy user attempts through a shared
identity, and the 12-per-minute sensitive limit applies to login, OTP, reader, tips and
comments.

## ADR-016 — Caddy On-Demand TLS with an authorization endpoint

**Decision:** Caddy issues certificates on demand for any custom domain, and asks the
API `GET /api/public/domain/ask?domain=<host>` before requesting a certificate. The
endpoint returns 200 only for a verified, active, non-suspended, non-expired domain of
an active or trial tenant, and 403 otherwise. `PROVISIONING_MODE` selects
`caddy_ondemand` or `manual`. In non-production a missing certificate is simulated;
in production the domain stays `provisioning` until the first HTTPS handshake.

**Why:** Tenants can add or remove domains without editing the VPS, and Caddy never
obtains certificates for unknown or suspended hosts. The API stays free of root and
shell access.

**Trade-off:** The ask endpoint must be publicly reachable by Caddy, and ACME rate
limits still apply. Operators need `sudo caddy validate` and one real issuance check on
the VPS; local tests cover the ask logic but not a real ACME challenge.

## ADR-017 — Subscription money in paise and data never auto-deleted

**Decision:** All subscription, plan, invoice and payment amounts are stored as integer
paise (₹500 = 50000, ₹6,000 = 600000). The Starter plan includes a custom domain only
on annual billing. Expiry moves a subscription to grace or suspended and can suspend
the tenant, but no process deletes tenant data automatically.

**Why:** Integer paise avoids rounding drift, and keeping data after suspension lets a
tenant reactivate without data loss.

**Trade-off:** Every display and PDF path formats paise explicitly. Operators must
retain suspended tenants' storage and backups indefinitely unless a manual, audited
deletion is requested.

## ADR-018 — Independent interface languages with centralized dictionaries

**Decision:** Super Admin is always English. The tenant dashboard defaults to English
and offers an English/తెలుగు switcher backed by typed dictionaries in
`apps/web/src/lib/i18n/{en,te,index}.ts`; the choice is saved on the user record and
persists across logout/login. Public site default, reader preference and article
content language are separate settings. Switching the dashboard language never edits
published articles.

**Why:** Staff and readers must be able to choose languages independently, and public
Telugu content must stay Telugu even when the dashboard is English. A single
dictionary keeps both languages in sync.

**Trade-off:** Every new UI string needs an entry in both dictionaries; the dictionary
test fails when keys or placeholders drift. Article content translation stays a manual
editor action.
