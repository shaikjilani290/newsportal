# VPS deployment (no Docker)

Target: Ubuntu 24.04 LTS, 4 vCPU / 8 GB RAM minimum, 80 GB SSD.

## 1. Packages

```bash
sudo apt update
sudo apt install -y curl git build-essential mysql-server redis-server caddy \
  libvips42 ffmpeg fonts-noto-core fonts-noto-telugu
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo corepack enable
```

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
sudo -u newsportal cp .env.example .env
sudo -u newsportal chmod 600 .env
```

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

If pnpm is not at `/usr/local/bin/pnpm`, adjust `ExecStart` in
`news-web.service` (`command -v pnpm`).

## 6. Caddy

Install the stock package, copy `infra/Caddyfile` to `/etc/caddy/Caddyfile`,
replace domains and the email, then:

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Point DNS `A/AAAA` records for the platform, every tenant hostname and the media
host at the server **before** reloading. For wildcard tenant domains use a DNS
challenge build of Caddy (`xcaddy build --with github.com/caddy-dns/cloudflare`)
rather than the stock binary.

## 7. Backups

```bash
sudo install -m 755 infra/backup.sh /usr/local/bin/news-backup
sudo -u newsportal /usr/local/bin/news-backup
# cron: 15 2 * * * cd /srv/news-portal && ./infra/backup.sh >> storage/backups/backup.log 2>&1
```

Copy `storage/backups` off the server (object storage or another host). Test a
restore quarterly with `infra/restore.sh <backup-dir> --yes`.

## 8. Shared-host storage gateway

See `tools/storage-gateway/README.md`. Build the ZIP with `pnpm package:gateway`,
upload it to cPanel, create `config.php` from the example, and set `STORAGE_DRIVER=gateway`
plus `GATEWAY_URL`, `GATEWAY_PUBLIC_URL` and `GATEWAY_SECRET`. Keep the media host
behind HTTPS and restrict `GATEWAY_IP_ALLOWLIST` to the VPS address.
