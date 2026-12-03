#!/usr/bin/env bash
# Restore a backup produced by infra/backup.sh. Stops the app units first when
# systemd is available. Destructive: requires --yes.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
ARCHIVE="${1:-}"
CONFIRM="${2:-}"
[[ -n "$ARCHIVE" && -d "$ARCHIVE" ]] || { echo "Usage: $0 <backup-directory> --yes" >&2; exit 2; }
[[ "$CONFIRM" == "--yes" || "${CONFIRM_RESTORE:-}" == "1" ]] || { echo "Refusing without --yes" >&2; exit 2; }
ENV_FILE="${ENV_FILE:-$ROOT/.env}"
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
if [[ -f "$ARCHIVE/SHA256SUMS" ]]; then
  ( cd "$ARCHIVE" && sha256sum --check SHA256SUMS )
fi
if command -v systemctl >/dev/null && systemctl list-unit-files news-portal.target >/dev/null 2>&1; then
  systemctl stop news-portal.target || true
fi

CNF="$(mktemp)"; trap 'rm -f "$CNF"' EXIT; umask 077
CONF_PASSWORD="${DB_PASSWORD//\\/\\\\}"
CONF_PASSWORD="${CONF_PASSWORD//\"/\\\"}"
printf '[client]\nhost=%s\nport=%s\nuser=%s\npassword="%s"\ndefault-character-set=utf8mb4\n' \
  "${DB_HOST:-127.0.0.1}" "${DB_PORT:-3306}" "${DB_USER}" "$CONF_PASSWORD" >"$CNF"

echo "==> Restoring database (existing data is replaced where the dump writes)"
gunzip -c "$ARCHIVE/database.sql.gz" | mysql --defaults-extra-file="$CNF" "$DB_NAME"

if [[ -f "$ARCHIVE/uploads.tar.gz" ]]; then
  echo "==> Restoring upload storage"
  STORAGE_PARENT="$(dirname "$ROOT/${STORAGE_LOCAL_ROOT:-storage/uploads}")"
  mkdir -p "$STORAGE_PARENT"
  tar -xzf "$ARCHIVE/uploads.tar.gz" -C "$STORAGE_PARENT"
fi
if [[ -f "$ARCHIVE/gateway-storage.tar.gz" && -n "${GATEWAY_STORAGE_ROOT:-}" ]]; then
  mkdir -p "$(dirname "$GATEWAY_STORAGE_ROOT")"
  tar -xzf "$ARCHIVE/gateway-storage.tar.gz" -C "$(dirname "$GATEWAY_STORAGE_ROOT")"
fi
if command -v systemctl >/dev/null && systemctl list-unit-files news-portal.target >/dev/null 2>&1; then
  systemctl start news-portal.target
fi
echo "==> Restore complete. Check /health and the admin console."
