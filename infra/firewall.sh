#!/usr/bin/env bash
# Baseline host firewall (UFW) for the single-VPS deployment.
# Usage: sudo infra/firewall.sh
# Opens only SSH + HTTP/HTTPS; MySQL, Redis, the API (4000) and Next.js (3000)
# stay bound to loopback and are NOT exposed.
set -Eeuo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Run as root: sudo infra/firewall.sh" >&2
  exit 1
fi

apt-get update -y
apt-get install -y ufw

ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp comment 'HTTP (redirect + ACME)'
ufw allow 443/tcp comment 'HTTPS'
ufw --force enable
ufw status verbose

# Confirm app ports are not listening on a public interface (informational).
if command -v ss >/dev/null; then
  echo "==> Listening sockets on 4000/3000/3306/6379 (should be loopback only):"
  ss -ltnp | grep -E ':(3000|4000|3306|6379)\b' || true
fi
