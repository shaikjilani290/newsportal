# VPS deployment (no Docker)

Target: Ubuntu 24.04 LTS, 4 vCPU / 8 GB RAM minimum, 80 GB SSD.

Two reverse-proxy options are shipped: **Nginx + Certbot** (`infra/nginx/`, primary
Ubuntu path) and **Caddy** (`infra/Caddyfile`, zero-config ACME option). Use one.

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

Caddy alternative: install `caddy` from its official apt repo instead of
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

### Nginx + Certbot (primary)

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
repeats per tenant hostname. Wildcard tenant domains need a DNS-01 challenge.

### Firewall

```bash
sudo infra/firewall.sh
sudo ufw status verbose
```

Only SSH, 80 and 443 are opened. MySQL (3306), Redis (6379), API (4000) and web (3000)
must stay bound to loopback.

### Caddy alternative

Copy `infra/Caddyfile` to `/etc/caddy/Caddyfile`, replace domains and the ACME e-mail,
then `caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy`.
Point DNS before reloading.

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
