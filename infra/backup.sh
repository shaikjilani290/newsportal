#!/usr/bin/env bash
# Nightly logical backup: MySQL dump + upload storage, checksummed and retained.
# Usage: infra/backup.sh   (cron: 15 2 * * * cd /srv/news-portal && ./infra/backup.sh)
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
ENV_FILE="${ENV_FILE:-$ROOT/.env}"
[[ -f "$ENV_FILE" ]] || { echo "Missing $ENV_FILE" >&2; exit 1; }
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

: "${DB_NAME:?DB_NAME is required}"
: "${DB_USER:?DB_USER is required}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
ROOT_BACKUP="${BACKUP_DIR:-$ROOT/storage/backups}"
DEST="$ROOT_BACKUP/$STAMP"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
mkdir -p "$DEST"
chmod 700 "$ROOT_BACKUP" "$DEST"

CNF="$(mktemp)"
trap 'rm -f "$CNF"' EXIT
umask 077
CONF_PASSWORD="${DB_PASSWORD//\\/\\\\}"
CONF_PASSWORD="${CONF_PASSWORD//\"/\\\"}"
cat >"$CNF" <<EOF
[client]
host=${DB_HOST:-127.0.0.1}
port=${DB_PORT:-3306}
user=${DB_USER}
password="${CONF_PASSWORD}"
default-character-set=utf8mb4
EOF

echo "==> Dumping $DB_NAME"
mysqldump --defaults-extra-file="$CNF" --single-transaction --quick --routines --triggers \
  --set-gtid-purged=OFF "$DB_NAME" | gzip -9 >"$DEST/database.sql.gz"

echo "==> Archiving upload storage"
STORAGE_PARENT="$(dirname "$ROOT/${STORAGE_LOCAL_ROOT:-storage/uploads}")"
STORAGE_NAME="$(basename "${STORAGE_LOCAL_ROOT:-storage/uploads}")"
tar -czf "$DEST/uploads.tar.gz" -C "$STORAGE_PARENT" "$STORAGE_NAME"
if [[ "${STORAGE_DRIVER:-local}" == "gateway" && -n "${GATEWAY_STORAGE_ROOT:-}" && -d "${GATEWAY_STORAGE_ROOT}" ]]; then
  tar -czf "$DEST/gateway-storage.tar.gz" -C "$(dirname "$GATEWAY_STORAGE_ROOT")" "$(basename "$GATEWAY_STORAGE_ROOT")"
fi

printf 'created_utc=%s\ndatabase=%s\nstorage_driver=%s\n' "$STAMP" "$DB_NAME" "${STORAGE_DRIVER:-local}" >"$DEST/manifest.txt"
( cd "$DEST" && sha256sum ./* >SHA256SUMS )
echo "==> Backup written to $DEST"

find "$ROOT_BACKUP" -mindepth 1 -maxdepth 1 -type d -mtime "+$RETENTION_DAYS" -print -exec rm -rf {} +
echo "==> Done (retention ${RETENTION_DAYS}d)"
