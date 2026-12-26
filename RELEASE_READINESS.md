# Production release readiness

Date: 2026-12-26
Scope: application code, security, performance, and Ubuntu VPS deployment assets.
Method: build, unit/integration/security suites, E2E browser run, PHP gateway self-checks,
screenshot capture and static review of the checked-in deployment files. Live TLS, DNS,
firewall and reboot checks require the target Ubuntu host and were **not** executed here.

## Verdicts

| Area | Verdict | Evidence / remaining condition |
| --- | --- | --- |
| Application code | **READY** | `pnpm typecheck`, `pnpm lint`, `pnpm build`, API 31/31, web 7/7, worker 3/3, E2E 17/17, gateway 22/22. |
| Security posture | **READY with operator conditions** | Server-side console auth, open-redirect rejection, internal-header stripping, production secret validation, sanitized content, CSRF/cookies, rate limits and admin route consolidation are verified. Production still needs real secrets, `COOKIE_SECURE=true`, DNS/TLS and live keys. |
| Performance | **READY for single-VPS** | `pnpm lighthouse` 3/3 budgets pass (132.0KB home / 31.8KB search / 7.5KB RSS); `pnpm loadtest` 528/528 OK at 20-way concurrency, p95 928.5ms on this dev laptop. Re-run on VPS after warmup. |
| VPS deployment assets | **CONFIG READY — EXECUTION PENDING ON UBUNTU** | Nginx + Certbot configs, PHP-FPM pool, firewall, systemd units, production env template, rollback and runbook exist. They must be installed and validated on the real Ubuntu host. |
| Overall release | **CONDITIONALLY READY** | Application build is green and deployment assets are complete. Go-live is blocked only on operator-owned Ubuntu/DNS/TLS/credential steps. |

## Verified on 2026-12-26 (local Windows, MySQL 8.4 on 127.0.0.1:3310)

- `pnpm install` after dependency cleanup; lockfile updated. `next-intl`, `@nestjs/config`, API `adm-zip`/`pdf-lib`, worker `@news/api`/`typeorm` and root `wait-on` removed unused.
- `pnpm typecheck` — 4/4 workspace projects pass.
- `pnpm lint` — 0 errors, 0 warnings.
- `pnpm --filter @news/api test` — 5 suites, 31/31 tests across the isolated `news_portal_test` database.
- `pnpm --filter @news/web test` — 2 files, 7/7 tests.
- `pnpm --filter @news/worker test` — 1 suite, 3/3 tests.
- `pnpm --filter @news/shared build`, API, worker and web production builds pass.
- `pnpm gateway:test` — 22/22 PHP checks.
- `pnpm --filter @news/web exec playwright test` — 11/11 existing + 6/6 new console/security boundary tests = 17/17.
- `pnpm lighthouse` — budgets pass: `/` 132.0KB 113ms, `/search?q=news` 31.8KB 82ms, `/rss.xml` 7.5KB 43ms.
- `pnpm loadtest` — 528 requests, 528 OK, 0 failed, 35.2 rps, p95 928.5ms, p99 1776.2ms against the production build on this laptop.
- Screenshots refreshed in `docs/screenshots/` from the production build.
- Note: an early concurrent `pnpm dev` + `pnpm build` damaged the local pnpm store links on this Windows machine; `pnpm install --force` restored them, then builds and checks above were re-run successfully. Never run dev and build concurrently against the same workspace.

## Regression coverage added

- Shared URL helpers and schema URL validation (`apps/api/test/url-safety.spec.ts`): protocol-relative, scheme, backslash and control-character rejection for redirects, canonical URLs, menu links, social/live TV URLs, ads, push links, video sources and redirects.
- Web `postLoginPath` role containment (`apps/web/src/lib/auth-redirect.test.ts`).
- Sanitization (`apps/api/test/sanitize.spec.ts`): rich text/page/ad stripping and strict AdSense loader/push validation.
- Rate-limit/internal-header/input boundaries, legacy+site admin routes and scheduled publish promotion (`apps/api/test/rate-limit.spec.ts`).
- Browser access boundaries (`apps/web/e2e/security.spec.ts`): reader denied `/admin`, tenant admin denied `/superadmin`, external `next` ignored, spoofed proxy headers stripped, forged cookie does not render a console, platform login gate.

## Changes in this release

- **Tenant isolation**: test DB guard, dedicated `.env.test`, artifact roots redirected to `.local/test-*`; Jest global setup migrates and seeds the test DB.
- **Auth hardening**: middleware strips spoofed internal/tenant/proxy headers; `/admin` and `/superadmin` are gated server-side by session and role; expired cookies trigger a silent refresh or login redirect; post-login redirects are role-scoped and open-redirect safe; Google OAuth `return_to` is normalized.
- **API hardening**: production environment assertions; `API_HOST` loopback bind; untrusted tenant override removed; rate-limit internal-token exemption limited to non-sensitive routes; Zod validation errors mapped to HTTP 400; legacy `/admin/pages|menus|ads` consolidated onto the site controller while preserving URLs.
- **Content safety**: server-side HTML sanitization for rich text, static pages, ad HTML and a strict AdSense snippet allow-list.
- **Freshness**: retired ISR revalidation (dynamic pages, no-op revalidate service/worker handler) and added a minute scheduled-publish sweep that promotes due `scheduled` articles exactly once.
- **Dependencies**: removed unused packages and updated lockfile; dependency reinstall verified from scratch (`pnpm install --force` restored a truncated Next.js install).
- **Deployment**: added `.env.production.example`, `infra/nginx/*`, `infra/php-fpm/*`, `infra/firewall.sh`, `infra/rollback.sh`; updated systemd units (`Restart=always`, loopback bindings) and docs.

## Pending operator verification on Ubuntu (not executable on this Windows machine)

- `sudo nginx -t` and `systemctl reload nginx` with real hostnames.
- `sudo certbot --nginx` certificate issuance/renewal and DNS A/AAAA records.
- `sudo ufw status verbose` from `infra/firewall.sh`.
- systemd enable/start and **one reboot** confirming `news-portal.target` recovers API, web and worker.
- PHP-FPM pool validation and a live signed upload through Nginx to the gateway.
- Replace every placeholder in `.env` from `.env.production.example`; verify API boots with `NODE_ENV=production` (it will refuse placeholder secrets).
- Live Razorpay/SMTP/Google credentials and real payment/e-mail tests.
