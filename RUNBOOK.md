# Runbook

Operational instructions for the Telugu/English news platform. Commands assume the
repository root. Windows PowerShell notes are included where they differ.

## 1. Local development

### 1.1 Services

| Service | Command | Port |
| --- | --- | --- |
| MySQL | system service or bundled data dir | 3310 (this machine) |
| API | `pnpm dev:api` | 4000 |
| Web | `pnpm dev:web` | 3000 |
| Worker | `pnpm dev:worker` | — |
| Storage gateway | `pnpm gateway` | 8081 |

`pnpm dev` starts all four in parallel. Keep the terminal running.

### 1.2 First-time database

```bash
pnpm migrate
pnpm seed
```

The seed is idempotent and creates the demo tenant, categories, districts, sample
articles, homepage blocks, plans, staff, reader and platform owner. To rebuild from
scratch:

```bash
pnpm reset -- --yes
```

This drops `news_portal` and `news_portal_test`, removes local uploads, migrates and
seeds. Never run it against production.

### 1.3 URLs and hosts

- Publication: <http://demo.localtest.me:3000>
- Tenant login: <http://demo.localtest.me:3000/login>
- Platform console: <http://platform.localtest.me:3000/superadmin>
- API health: <http://127.0.0.1:4000/api/health> (public liveness is `/health`)
- Gateway health: <http://127.0.0.1:8081/health>
- Console gate: `/admin` and `/superadmin` require a server-verified session; readers are
  redirected to `/login`, tenant admins cannot open `/superadmin`, and only an active
  staff session can open `/admin`. Refresh cookies handle expired access tokens silently.
- The Next.js `/api` proxy strips browser-supplied `X-Internal-Token`, `X-Tenant-Slug`,
  `X-Platform-Context` and `X-Revalidate-Secret`; the API also validates WAF/proxy headers.

`*.localtest.me` publicly resolves to `127.0.0.1`. For offline environments add hosts
entries:

```
127.0.0.1 demo.localtest.me platform.localtest.me
```

### 1.4 Local accounts

| Role | Email | Password |
| --- | --- | --- |
| Platform owner | `super@platform.local` | `SuperAdmin#2026` |
| Tenant admin | `admin@demo.test` | `DemoAdmin#2026` |
| Reader | `reader@demo.test` | `Reader#2026` |

Change these before seeding any non-local environment.

### 1.5 Verification

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm --filter @news/worker test
pnpm gateway:test
pnpm --filter @news/web exec playwright test
```

Playwright expects the API, web, MySQL and seeded demo data to be running. It starts
its own browser and uses the `desktop-chromium` and `mobile-chromium` projects. The API
tests migrate and seed `news_portal_test`; the dev database `news_portal` is untouched.

Never run `pnpm dev` at the same time as a build or test run: on Windows this corrupts
`node_modules/.pnpm` links (Next/esbuild files disappear) and `nest start --watch`
deletes `apps/api/dist`. If that happens, stop servers, run `pnpm install --force`, then
rebuild shared, api, worker and web. `pnpm install --frozen-lockfile` fails after partial
damage (`ENOENT ... esbuild ...`); use `--force` for recovery.

## 2. Production deployment (Ubuntu 24.04, no Docker)

Full host layout and package list: `infra/README.md`.

### 2.1 Host preparation

```bash
sudo apt update
sudo apt install -y curl git build-essential mysql-server redis-server caddy \
  libvips42 ffmpeg fonts-noto-core fonts-noto-telugu
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo corepack enable
sudo useradd --system --create-home --home-dir /srv/news-portal \
  --shell /usr/sbin/nologin newsportal
sudo git clone <repository-url> /srv/news-portal
sudo chown -R newsportal:newsportal /srv/news-portal
```

### 2.2 Database

Create the production and test databases with a dedicated user (utf8mb4). Keep MySQL
bound to `127.0.0.1`. Do not use the seed credentials in production.

```sql
CREATE DATABASE news_portal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE news_portal_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'newsportal'@'127.0.0.1' IDENTIFIED BY '<strong-password>';
GRANT ALL PRIVILEGES ON news_portal.* TO 'newsportal'@'127.0.0.1';
GRANT ALL PRIVILEGES ON news_portal_test.* TO 'newsportal'@'127.0.0.1';
FLUSH PRIVILEGES;
```

### 2.3 Environment

```bash
sudo -u newsportal cp /srv/news-portal/.env.production.example /srv/news-portal/.env
sudo -u newsportal chmod 600 /srv/news-portal/.env
```

Replace every `REPLACE_WITH_*` placeholder. The API validates the environment at boot
in production and refuses to start on placeholder/weak secrets, a development database
password, or `COOKIE_SECURE=false`. Set at minimum: `NODE_ENV=production`, `WEB_URL`,
`PLATFORM_HOST`, `PLATFORM_DOMAIN`, `DB_*`, strong unique
JWT/CSRF/encryption/internal/gateway/webhook secrets, `COOKIE_SECURE=true`,
`CACHE_DRIVER=redis`, `QUEUE_DRIVER=redis`, `CORS_ORIGINS`, `STORAGE_DRIVER` and storage
settings, live Razorpay keys, and the mail/SMTP settings. Keep
`PROVISIONING_MODE=caddy_ondemand` for automatic per-tenant SSL through Caddy On-Demand
TLS (or `manual` when you issue certificates yourself with Nginx + Certbot). Every
variable is described in `.env.example` and `.env.production.example`.

Generate secrets with:

```bash
openssl rand -base64 48
```

Never commit `.env` or production keys. Rotate all seed secrets before cutover.

### 2.4 Build, migrate, seed

```bash
sudo -u newsportal pnpm install --frozen-lockfile
sudo -u newsportal pnpm build
sudo -u newsportal pnpm migrate
# First install only, after changing SEED_* values:
sudo -u newsportal pnpm seed
```

### 2.5 systemd

```bash
sudo cp /srv/news-portal/infra/systemd/news-*.service \
  /srv/news-portal/infra/systemd/news-portal.target /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now news-portal.target
sudo systemctl status news-portal.target
journalctl -u news-api -u news-web -u news-worker -f
```

Units use `Restart=always` and are enabled at boot. The API binds `API_HOST=127.0.0.1`
and Next.js binds `127.0.0.1:3000`; only the reverse proxy is public. If `node` or `pnpm`
is not at the path used in the units, fix `ExecStart` (`command -v node`).

### 2.6 Reverse proxy, automatic tenant SSL and firewall

The recommended production proxy is **Caddy On-Demand TLS**. One catch-all block
serves every tenant custom domain, alias and platform subdomain; Caddy asks the API
before issuing any certificate and never needs a vhost edit or reload for a new tenant.

1. Point DNS `A`/`AAAA` records for the platform host and the platform wildcard
   (`*.example.com` for tenant platform subdomains) at this VPS. Custom tenant domains
   point their own `A` record at the VPS when the tenant connects them.
2. Install Caddy from the official repository and deploy the shipped config:

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
sudo cp /srv/news-portal/infra/Caddyfile /etc/caddy/Caddyfile
# edit the ACME e-mail and platform hostname, then:
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

3. Ports 80/443: Caddy must own them. If Nginx/Apache is already running on this VPS,
   either move each existing vhost into `/etc/caddy/Caddyfile` as its own `host { ... }`
   block (exact host blocks win over the catch-all tenant block) and run
   `sudo systemctl disable --now nginx`, or keep that proxy and use the manual Nginx
   path below. Existing applications are never removed by the app deployment.

How the tenant SSL flow works:

- `PROVISIONING_MODE=caddy_ondemand` (default), `CADDY_ASK_URL=http://127.0.0.1:4000/api/public/domain/ask`.
- Caddy's `on_demand_tls { ask ... }` calls `GET /api/public/domain/ask?domain=<host>`.
  The API answers `200` only for a verified (or provisioning/SSL-active), non-suspended,
  non-expired domain of an active/trial tenant; unknown, unverified, suspended and
  malformed hostnames get `403`, so they never consume ACME rate limits.
- The API validates hostnames (`assertSafeDomain`), rejects command injection and never
  runs root commands or shell commands. It records provisioning attempts, retries and
  audit/provisioning logs in the Super Admin console.
- After ownership is verified, the first HTTPS request triggers real certificate
  issuance. The scheduled SSL check/renewal job updates status before expiry; in
  production a fresh domain stays `provisioning` until the first handshake succeeds.

Apply the host firewall and confirm app ports are loopback only:

```bash
sudo /srv/news-portal/infra/firewall.sh
sudo ufw status verbose
```

Manual alternative (Nginx + Certbot, `PROVISIONING_MODE=manual`):

```bash
sudo mkdir -p /etc/nginx/snippets
sudo cp /srv/news-portal/infra/nginx/snippets/*.conf /etc/nginx/snippets/
sudo cp /srv/news-portal/infra/nginx/news-portal.conf /etc/nginx/sites-available/
# edit server_name + certificate paths for real domains
sudo ln -s /etc/nginx/sites-available/news-portal.conf /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d platform.example.com -d demo.example.com -d media.example.com
sudo certbot renew --dry-run
```

Both proxies terminate TLS, strip browser-supplied internal headers, set the real public
host/scheme and proxy `/api/*` and `/media/*` to NestJS (:4000) and everything else to
Next.js (:3000). Do not expose :4000 or :3000 directly.

### 2.6b Boot recovery and rollback

Reboot the server once during go-live and confirm the stack recovers:

```bash
systemctl is-active news-api news-web news-worker news-portal.target
curl -fsS http://127.0.0.1:4000/health
```

Roll back the application to a previous git ref without touching data:

```bash
sudo -u newsportal /srv/news-portal/infra/rollback.sh <previous-git-ref>
```

If the prior release predates a migration, restore its matching database backup first
(`infra/restore.sh storage/backups/<STAMP> --yes`).

### 2.7 Tenant onboarding (10-step wizard)

Sign in to `https://<platform-host>/login` as the platform owner and open **Onboarding**
in the Super Admin console (English-only interface). The wizard resumes a saved draft:

1. Newspaper name and business details.
2. Tenant owner account (email + password).
3. Subscription plan (Starter: ₹500/month or ₹6,000/year; monthly/annual, trial,
   optional paid invoice/payment record).
4. Domain: automatic platform subdomain (`<slug>.<PLATFORM_DOMAIN>`) or connect an
   existing domain (DNS `A` + `_newsportal.<domain>` TXT instructions are shown).
5. Logo upload and branding.
6. Public website default language (independent of the dashboard, which starts in English).
7. Website theme.
8. Verify DNS/domain ownership (platform subdomains verify automatically).
9. Provision hosting and SSL (Caddy On-Demand TLS; first HTTPS request issues the
   certificate in production).
10. Activate the newspaper website.

After activation the tenant admin signs in at the publication host. The dashboard opens
in English; staff can switch to తెలుగు from the header selector, and that preference is
saved per user across logout/login. The public website keeps its own default language
and published article content is never retranslated or modified.

Operational notes:

- New custom domains: point the `A` record at the VPS, add the TXT record, then use
  **Verify** in Super Admin → Domains. No Caddy/Nginx edit or restart is needed.
- Domain aliases (`kind=alias`) resolve to the same tenant; the primary domain can be
  changed in the tenant's Settings → Domains or from Super Admin → Domains.
- Suspending a domain or tenant immediately revokes TLS authorization (`ask` returns 403)
  and stops serving it; reactivation restores it. Data is never deleted automatically.
- Configure categories, districts, menu, homepage blocks, payment keys and SMTP in
  tenant settings after activation.

Public pages are rendered on demand with `no-store` (ISR revalidation is retired);
content changes are visible immediately, so no cache purge is required after publishing.

## 3. Storage gateway (cPanel)

```bash
pnpm package:gateway   # dist/storage-gateway.zip
```

1. Upload/extract the zip into a cPanel subdomain document root (e.g.
   `media.example.com`).
2. Copy `config/config.example.php` to `config/config.php` (or set the values in
   cPanel's PHP environment). Set `secret`, `publicBaseUrl`, `storageRoot` and
   `ipAllowlist` (the VPS address).
3. Ensure `storage/` is writable by PHP and not browsable; the shipped `.htaccess`
   blocks sensitive keys.
4. Test:

```bash
curl https://media.example.com/health
php tools/storage-gateway/tests/gateway.test.php
```

5. Point the app at the gateway:

```env
STORAGE_DRIVER=gateway
GATEWAY_URL=https://media.example.com
GATEWAY_PUBLIC_URL=https://media.example.com/media
GATEWAY_SECRET=<same secret as config.php>
```

6. Restart `news-api`. Existing local media is not moved automatically; migrate media by
   copying the local uploads tree to the gateway `storage/` root, preserving keys, then
   switch `STORAGE_DRIVER`.

## 4. Backups and restore

```bash
sudo -u newsportal /srv/news-portal/infra/backup.sh
sudo -u newsportal /srv/news-portal/infra/restore.sh <backup-dir> --yes
```

Schedule backups with cron and copy `storage/backups` off-host. Test a restore
quarterly. The backup covers MySQL and local uploads; gateway-hosted media must be
backed up by the cPanel account's own backup tooling.

## 5. Manual credentials still required for full production

These cannot be generated from code and must be supplied by the operator:

| Item | Where | Notes |
| --- | --- | --- |
| Google OAuth client | Google Cloud Console | Authorized redirect: `https://<platform-host>/api/auth/google/callback`; set `GOOGLE_CLIENT_ID/SECRET`. Leave empty to hide Google login. |
| Razorpay live keys | Razorpay Dashboard | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`; webhook URL `https://<tenant-host>/api/public/payments/razorpay/webhook`. |
| SMTP credentials | Mail provider | `SMTP_*`, then `MAIL_DRIVER=smtp`. |
| DNS + TLS | Domain registrar / Caddy | Platform wildcard + per-tenant A records; certificates are issued automatically by Caddy On-Demand TLS. |
| cPanel access | Hosting provider | Gateway upload, writable storage, secret and IP allow-list. |
| Object storage (optional) | S3-compatible provider | Reserved driver; not implemented in this build. |
| Push VAPID keys | Generated per tenant | Stored encrypted by the app during onboarding; no manual key needed. |

## 6. Troubleshooting

### "ప్రచురణ కనుగొనబడలేదు" (publication not found)

- Confirm the Host header matches a tenant domain or `<slug>.<PLATFORM_DOMAIN>`.
- Confirm the tenant is not suspended/deleted and the domain record is not pending,
  suspended, failed or expired. A platform subdomain only serves after its domain
  row is verified/provisioned.
- For internal Next.js calls, ensure `INTERNAL_API_TOKEN` matches and
  `API_INTERNAL_URL` is reachable from the web process.
- Clear the tenant resolution cache by restarting the API after domain changes.

### Caddy does not issue a certificate for a tenant domain

- Confirm DNS `A`/`AAAA` for the domain points to this VPS (Caddy HTTP-01/TLS-ALPN
  challenge needs public DNS).
- Check the authorization decision from the API:
  `curl -i "http://127.0.0.1:4000/api/public/domain/ask?domain=<host>"` — it must be
  `200`; `403` means the domain is unknown, unverified, suspended/expired, or belongs to
  an inactive tenant. Verify ownership first in Super Admin → Domains and check the
  provisioning log.
- Ensure Caddy (not Nginx) owns ports 80/443 and `on_demand_tls { ask ... }` is present
  in the global options block. Validate with `sudo caddy validate --config /etc/caddy/Caddyfile`
  and inspect `journalctl -u caddy -f`.
- Check `PROVISIONING_MODE=caddy_ondemand` and `CADDY_ASK_URL` in `.env`; on success the
  domain status moves to `ssl_active` and appears under Super Admin → SSL.

### Admin login fails with "Platform administrators must sign in on the platform domain"

- The browser request reached the API with a tenant host. In local development the
  Next.js `/api` proxy (not a direct `:4000` call) must be used; the middleware
  forwards `x-forwarded-host`. Restart Next after changing `next.config.mjs` or
  middleware.
- Verify `PLATFORM_HOST` exactly, including subdomain.

### "Cannot find module './NNNN.js'" after a build

A production `next build` and `next dev` share `apps/web/.next`. Running a build while
the dev server is live leaves the dev server referencing production chunks that were
replaced, producing `Cannot find module './NNNN.js'` from
`.next/server/webpack-runtime.js`.

Stop the web process, delete the build directory and restart dev:

```bash
# stop the pnpm dev / next dev process first
rm -rf apps/web/.next
pnpm --filter @news/web dev
```

Never run `pnpm build` while `pnpm dev` is serving the same workspace. For local
acceptance, stop `pnpm dev` first, run the build, then start the web server with
`pnpm --filter @news/web start` (production mode) or restart dev for hot reload.

### Next.js type errors after changing routes

Delete the stale build artifacts and restart:

```bash
rm -rf apps/web/.next
pnpm --filter @news/web dev
```

### MySQL connection refused

- Check the port: this machine uses `3310`, not 3306.
- Check `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`.
- Start MySQL: `sudo systemctl start mysql` (Linux) or the bundled data directory
  script (Windows).

### E-paper stays "processing"

- Confirm the worker is running and can reach MySQL.
- Inspect the job: super admin → Jobs, or `jobs` table. Retry from the console.
- Verify mupdf/sharp dependencies and PDF permissions; check worker logs
  (`journalctl -u news-worker -f`).
- A failed job backs off with bounded retries; after the limit it is marked failed and
  must be retried manually.

### Media uploads fail with gateway errors

- Check clock skew between VPS and cPanel (HMAC timestamps allow 300 s by default).
- Confirm the shared secret matches on both sides.
- Confirm `GATEWAY_IP_ALLOWLIST` includes the VPS IP, and PHP upload limits exceed
  `STORAGE_MAX_IMAGE_BYTES` / `GATEWAY_MAX_BYTES`.

### Gateway PHP tests

```bash
php tools/storage-gateway/tests/gateway.test.php
```

The tests use PHP streams and do not require the cURL extension.

## 7. Go-live checklist

- [ ] Production secrets generated and `.env` permission `600`.
- [ ] Seed passwords changed/removed; demo tenant data removed or replaced.
- [ ] Domain DNS validated; Caddy On-Demand TLS `ask` endpoint returns 200 for a
      verified tenant domain and 403 for an unknown host.
- [ ] Razorpay live keys and webhook configured and test-captured.
- [ ] SMTP configured and a test invoice/newsletter delivered.
- [ ] Storage driver selected, gateway health verified, sample upload committed.
- [ ] Worker processing verified with a real PDF.
- [ ] Backup cron installed and one restore rehearsed.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm e2e` green.
- [ ] Monitoring/alert webhook configured (`ALERT_WEBHOOK_URL`).
- [ ] Operator has run `sudo nginx -t`, `certbot renew --dry-run`, `ufw status`, and one
      server reboot confirming `news-portal.target` recovery.
- [ ] Production `.env` boots with `NODE_ENV=production` and no placeholder/weak values,
      and MySQL/Redis/API/web ports are loopback only.
- [ ] Super admin and tenant admin 2FA enabled for real operators.
- [ ] Admin consoles verified end-to-end over HTTPS: reader denied `/admin`, tenant admin
      denied `/superadmin`, and spoofer headers ignored.