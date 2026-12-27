# VPS deployment (no Docker)

Target: Ubuntu 24.04 LTS, 4 vCPU / 8 GB RAM minimum, 80 GB SSD.

Two reverse-proxy options are shipped: **Caddy On-Demand TLS** (`infra/Caddyfile`,
recommended: automatic certificates for unlimited tenant domains with no per-tenant
edits or reloads) and **Nginx + Certbot** (`infra/nginx/`, manual per-domain
certificates). Use one proxy on ports 80/443.

> Every command in this file must be run on the target Ubuntu host. The configurations
> were reviewed on Windows but live validation (`nginx -t`, Certbot, UFW, reboot) is
> pending operator execution — see `RELEASE_READINESS.md`.

## 1. Packages

Nginx path:

```bash
sudo apt update
sudo apt install -y curl git build-essential mysql-server redis-server nginx certbot \
  python3-certbot-nginx php8.3-fpm php8.3-cli php8.3-mbstring \
  libvips42 ffmpeg fonts-noto-core fonts-noto-telugu
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo corepack enable
```

Caddy alternative: install `caddy` from its official apt repo (see section 6) instead of
`nginx certbot python3-certbot-nginx` and copy `infra/Caddyfile`.

Create the service user and layout:

```bash
sudo useradd --system --create-home --home-dir /srv/news-portal --shell /usr/sbin/nologin newsportal
sudo git clone <your-repository-url> /srv/news-portal
sudo chown -R newsportal:newsportal /srv/news-portal
sudo -u newsportal corepack prepare pnpm@10.34.5 --activate
```

## 2. MySQL + Redis

```sql
CREATE DATABASE news_portal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE news_portal_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'newsportal'@'127.0.0.1' IDENTIFIED BY '<strong-password>';
GRANT ALL PRIVILEGES ON news_portal.* TO 'newsportal'@'127.0.0.1';
GRANT ALL PRIVILEGES ON news_portal_test.* TO 'newsportal'@'127.0.0.1';
FLUSH PRIVILEGES;
```

Set `bind-address = 127.0.0.1` in `/etc/mysql/mysql.conf.d/mysqld.cnf`. Redis is
local only by default. Use `CACHE_DRIVER=redis` and `QUEUE_DRIVER=redis` on a VPS.

## 3. Environment

```bash
sudo -u newsportal cp .env.production.example .env
sudo -u newsportal chmod 600 .env
```

`.env.production.example` is the production template. The API validates the environment
at boot and **refuses to start** in production when a secret is missing, a placeholder
or weak value is used, the database password is a known development default, or
`COOKIE_SECURE=false`. Replace every `REPLACE_WITH_*` value.

Production values that must change:

| Variable | Production value |
| --- | --- |
| `NODE_ENV` | `production` |
| `WEB_URL` | `https://platform.example.com` |
| `STORAGE_PUBLIC_BASE_URL` | `https://media.example.com/media` (gateway) or `https://demo.example.com/media` |
| `COOKIE_SECURE` | `true` |
| `COOKIE_DOMAIN` | empty for host-only cookies (recommended across tenant domains) |
| `CORS_ORIGINS` | comma-separated exact HTTPS origins |
| `CACHE_DRIVER` / `QUEUE_DRIVER` | `redis` |
| `RAZORPAY_MODE` / keys | live keys from the Razorpay dashboard |
| `GOOGLE_CLIENT_ID/SECRET` | Google Cloud OAuth web client (optional) |

Generate secrets once with `openssl rand -base64 48` and never commit them.

## 4. Build + migrate

```bash
sudo -u newsportal pnpm install --frozen-lockfile
sudo -u newsportal pnpm --filter @news/shared build
sudo -u newsportal pnpm --filter @news/api build
sudo -u newsportal pnpm --filter @news/worker build
sudo -u newsportal pnpm --filter @news/web build
sudo -u newsportal pnpm --filter @news/api migration:run
sudo -u newsportal pnpm --filter @news/api seed   # first install only; change seed passwords first
```

## 5. systemd

```bash
sudo cp infra/systemd/news-*.service infra/systemd/news-portal.target /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now news-portal.target
sudo systemctl status news-portal.target
```

All units use `Restart=always` and are enabled on boot. `news-web.service` binds
`127.0.0.1:3000` and the API binds `API_HOST=127.0.0.1`. If pnpm or Node is elsewhere,
adjust `ExecStart` (`command -v node`, `command -v pnpm`).

Boot-recovery check (required once): `sudo reboot`, then after reconnecting:

```bash
systemctl is-active news-api news-web news-worker news-portal.target
curl -fsS http://127.0.0.1:4000/health
```

## 6. Reverse proxy, TLS and firewall

### Caddy On-Demand TLS (recommended for multi-tenant domains)

Install Caddy from the official apt repository (not the older Ubuntu package), then
copy the shipped config. It contains an explicit block for the platform host and a
catch-all `https://` block that serves every tenant domain, alias and platform
subdomain.

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
sudo cp infra/Caddyfile /etc/caddy/Caddyfile
# edit the ACME e-mail and platform hostname in /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

If Nginx is also installed, stop and disable it first (`sudo systemctl disable --now
nginx`) so Caddy owns ports 80/443. Other applications on the VPS stay online: add one
site block per existing hostname to `/etc/caddy/Caddyfile` (for example
`shop.example.com { reverse_proxy 127.0.0.1:8081 }`); Caddy matches exact hosts before
the catch-all tenant block.

How automatic SSL works:

1. The Super Admin creates/verifies a tenant domain. The API validates the hostname and
   stores it in `tenant_domains`.
2. The first HTTPS request to that hostname makes Caddy call
   `GET http://127.0.0.1:4000/api/public/domain/ask?domain=<host>`.
3. The API answers `200` only when the domain is verified/active, not suspended or
   expired, and belongs to an active or trial tenant; otherwise `403`. Unknown and
   unauthorized hosts never get a certificate.
4. Caddy issues the certificate through ACME and renews it automatically. The API never
   executes shell commands, and no port or vhost change is needed per tenant.
5. DNS for a domain must already point to this VPS. A DNS `A` record is created by the
   operator or registrar; the app validates domain names and rejects injection attempts.

Set `PROVISIONING_MODE=caddy_ondemand` in `.env` (the default). The API checks the live
TLS certificate when provisioning/renewing; in production a new domain stays
`provisioning` until the first HTTPS request completes the handshake, then becomes
`ssl_active`. Use `PROVISIONING_MODE=manual` with the Nginx path below if you do not run
Caddy.

### Nginx + Certbot (manual per-domain certificates)

```bash
sudo mkdir -p /etc/nginx/snippets
sudo cp infra/nginx/snippets/*.conf /etc/nginx/snippets/
sudo cp infra/nginx/news-portal.conf /etc/nginx/sites-available/
# edit server_name + certificate paths for your real domains, then:
sudo ln -s /etc/nginx/sites-available/news-portal.conf /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d platform.example.com -d demo.example.com -d media.example.com
sudo certbot renew --dry-run
```

`news-portal.conf` strips browser-supplied `X-Internal-Token`, `X-Tenant-Slug`,
`X-Platform-Context` and `X-Revalidate-Secret`, sets the real public Host/HTTPS scheme,
proxies `/api/*` and `/media/*` to the API, sets `client_max_body_size 210m`, and
repeats per tenant hostname. Wildcard tenant domains need a DNS-01 challenge. This path
requires a server-block edit and a certificate per new domain; use `PROVISIONING_MODE=manual`
so the API records domains as awaiting manual certificates.

### Firewall

```bash
sudo infra/firewall.sh
sudo ufw status verbose
```

Only SSH, 80 and 443 are opened. MySQL (3306), Redis (6379), API (4000) and web (3000)
must stay bound to loopback.

## 7. Backups, restore and rollback

```bash
sudo install -m 755 infra/backup.sh /usr/local/bin/news-backup
sudo -u newsportal /usr/local/bin/news-backup
# cron: 15 2 * * * cd /srv/news-portal && ./infra/backup.sh >> storage/backups/backup.log 2>&1
```

Copy `storage/backups` off the server (object storage or another host). Test a
restore quarterly with `infra/restore.sh <backup-dir> --yes`.

Rollback the application without touching data:

```bash
sudo -u newsportal infra/rollback.sh <previous-git-ref>
# If the prior release predates a migration, restore its matching database backup first.
sudo -u newsportal infra/restore.sh storage/backups/<STAMP> --yes
```

## 8. Shared-host or VPS storage gateway

See `tools/storage-gateway/README.md`. Build the ZIP with `pnpm package:gateway`,
upload it to cPanel, create `config.php` from the example, and set `STORAGE_DRIVER=gateway`
plus `GATEWAY_URL`, `GATEWAY_PUBLIC_URL` and `GATEWAY_SECRET`. Keep the media host
behind HTTPS and restrict `GATEWAY_IP_ALLOWLIST` to the VPS address.

To host the gateway on the same Ubuntu VPS instead of cPanel, install PHP 8.3-FPM,
copy `tools/storage-gateway/*` to `/var/www/storage-gateway`, install
`infra/php-fpm/news-portal-gateway.conf` into `/etc/php/8.3/fpm/pool.d/` (fill the
commented env values with the same `GATEWAY_*` settings as the API) and install
`infra/nginx/media-gateway.conf` in `/etc/nginx/sites-available/`, then issue its
certificate with `certbot --nginx -d media.example.com`.
