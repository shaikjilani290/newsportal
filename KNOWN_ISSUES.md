# Known issues and limitations

Last verified: 2026-12-27.

The local build is green. The items below are either environment limitations of this
machine or work that is intentionally left for production onboarding. Nothing here
blocks the checked-in local flows.

## Environment limitations

1. **MySQL root password is unknown on this machine.** The local server runs on
   `127.0.0.1:3310` with the application user `newsportal`. The app user owns the
   databases and can run migrations and seeds. Schema changes that require root (server
   tuning, creating new users) must be performed by the operator with their own admin
   credentials. Documented in `RUNBOOK.md`.
2. **PHP has no cURL extension on this machine.** The gateway and its tests use PHP
   streams and the built-in server, so this is not a functional blocker. cPanel hosts
   normally enable cURL; the gateway does not require it.
3. **Google OAuth is disabled.** `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are empty, so
   `/api/auth/google/status` correctly reports `enabled: false` and the UI hides the
   button. The callback route and code path exist and were exercised structurally; a
   live consent round-trip needs real credentials.
4. **Razorpay live mode is not configured.** The integration runs in test/mock mode with
   placeholder keys. Live checkout and webhook signature verification need the
   publication's Razorpay account keys.
5. **MinIO/S3 driver is reserved.** Storage currently supports `local` and `gateway`.
   The driver interface is ready, but an S3 implementation is not part of this build.
6. **Redis and Meilisearch are optional and not installed here.** Cache and queue run in
   memory/MySQL, search uses MySQL FULLTEXT. Enabling Redis/Meilisearch requires the
   corresponding services and environment values.

## Functional limitations

1. **E-paper clip sharing is reader-driven by design.** The tenant admin can view an
   edition and allocate clip metadata; public clipping is performed by a reader
   selecting a region on a page and sharing the generated signed URL. There is no
   automatic article-to-clip OCR/association.
2. **Live analytics are near-real-time, not streaming.** Pageviews are inserted as raw
   rows and aggregated on request. Realtime reads the last few minutes; dashboards are
   not websocket-pushed.
3. **Search relevance is basic.** MySQL ngram FULLTEXT is adequate for Telugu headlines
   and standfirsts; it does not provide typo tolerance or synonym ranking. Meilisearch is
   the intended upgrade when the driver is configured.
4. **Push notifications require browser permission and VAPID keys per tenant.** They
   cannot be validated end-to-end in headless CI; the subscription endpoint and worker
   campaign delivery are covered by code paths and the manifest/service-worker tests.
5. **E-mail delivery defaults to the log driver.** Messages are written under
   `storage/mail` for local inspection. SMTP credentials are required for real mail.
6. **No multi-region or horizontal web scaling in this iteration.** The documented
   topology is a single VPS with systemd. Public pages are rendered dynamically with
   `no-store`; ISR tag revalidation has been retired rather than targeted at one instance.
7. **The storage gateway is single-node.** It writes to one cPanel account's disk. There
   is no cross-node replication; backups are the operator's responsibility.

## SaaS, domains and language limitations

1. **On-Demand TLS needs a public ask endpoint.** Caddy asks
   `/api/public/domain/ask` before issuing a certificate. In local development a missing
   certificate is simulated and `PROVISIONING_MODE=manual` is the fallback. Real ACME
   issuance and renewal were not exercised on this machine; validate Caddy and issue one
   test certificate on the VPS.
2. **Domain ownership is verified by DNS TXT or CNAME instructions.** Automatic DNS
   provider APIs are not integrated, so the tenant or operator must add the records.
3. **Suspended or expired tenants keep their data.** No job deletes a tenant, domain,
   media or article automatically. Cleanup is a manual, audited operator action.
4. **Trial length, limits, features, coupons and prices are configuration, not billing
   logic.** Payments and invoices follow the same Razorpay mock/live path as reader
   subscriptions; live capture still needs real keys (item 4 above).
5. **Dashboard translations cover the admin and Super Admin screens.** Article bodies,
   user-uploaded images and third-party content are not translated automatically.

## Host verification pending (Ubuntu)

These are deployment assets written and reviewed on Windows but not executed on the
target host. They are not code defects; each is marked pending in `RELEASE_READINESS.md`.

- Caddy syntax (`sudo caddy validate`), On-Demand TLS issuance/renewal and DNS A/AAAA
  records require real hostnames and a public ask endpoint (Nginx+Certbot remains the
  documented alternative).
- systemd reboot recovery and `Restart=always` behavior must be observed after one
  reboot on the VPS.
- `infra/firewall.sh` (UFW) must be applied and inspected on the VPS.
- The optional VPS PHP-FPM pool and Nginx gateway block need a live signed upload test.
- Production `.env` boot with real secrets must be confirmed; the API refuses
  placeholder secrets by design.

## Token/session lifetime note

`tn_rt` (refresh cookie) is scoped to `/api/auth` and `tn_csrf` is short-lived; when the
access cookie expires the console renders `SessionRefresher` and silently refreshes via
`POST /api/auth/refresh`. If the CSRF cookie has also expired, the middleware sends the
user to `/login?next=...`; signing in again restores the session. No privileged HTML is
ever rendered for an invalid session.

## Testing notes

- Playwright runs against live local API, MySQL and Next servers. It requires the seed
  data and the four background processes described in `RUNBOOK.md`.
- The test suite uses the real MySQL test database (`news_portal_test`), isolated by
  Jest global setup (migrate + seed) and `.local/test-*` artifact roots; the dev
  database is never touched.
- On this Windows machine, running `pnpm dev` and `pnpm build` concurrently corrupted
  the local pnpm store links; `pnpm install --force` restores them. Stop dev servers
  before building or running E2E servers against the same workspace.
- The lighthouse script is a budget smoke test, not a full Lighthouse audit. A complete
  audit requires Chrome, which this machine does not guarantee.
- The load test is a dependency-free HTTP smoke test; results on a developer laptop are
  indicative only and not a capacity guarantee.

## Deliberate non-goals

- Native mobile apps (the PWA is the mobile product).
- Docker images or Kubernetes manifests.
- Live payment settlement, tax filing or accounting exports beyond GST invoice PDFs.
- Automated onboarding e-mail when SMTP is not configured.
