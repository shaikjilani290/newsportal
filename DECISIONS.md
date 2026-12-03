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
