# Known issues and limitations

Last verified: 2026-12-03.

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
   topology is a single VPS with systemd. ISR revalidation targets one web instance.
7. **The storage gateway is single-node.** It writes to one cPanel account's disk. There
   is no cross-node replication; backups are the operator's responsibility.

## Testing notes

- Playwright runs against live local API, MySQL and Next servers. It requires the seed
  data and the four background processes described in `RUNBOOK.md`.
- The test suite uses the real MySQL test database; it is not mocked. Re-running after a
  schema change requires `pnpm migrate` against `DB_TEST_NAME`.
- The lighthouse script is a budget smoke test, not a full Lighthouse audit. A complete
  audit requires Chrome, which this machine does not guarantee.
- The load test is a dependency-free HTTP smoke test; results on a developer laptop are
  indicative only and not a capacity guarantee.

## Deliberate non-goals

- Native mobile apps (the PWA is the mobile product).
- Docker images or Kubernetes manifests.
- Live payment settlement, tax filing or accounting exports beyond GST invoice PDFs.
- Automated onboarding e-mail when SMTP is not configured.
