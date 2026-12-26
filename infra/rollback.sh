#!/usr/bin/env bash
# Roll back the application to the previous deployed revision without destroying
# data. Records the current revision to .deploy/previous before switching.
#
# Usage: infra/rollback.sh [git-ref]
# Without an argument it returns to the last successful deploy's predecessor
# stored in .deploy/previous. If migrations were applied, restore the matching
# backup from storage/backups/<timestamp> with infra/restore.sh <dir> --yes.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
STATE_DIR="$ROOT/.deploy"
PREV_FILE="$STATE_DIR/previous"

TARGET="${1:-}"
if [[ -z "$TARGET" ]]; then
  if [[ -f "$PREV_FILE" ]]; then
    TARGET="$(cat "$PREV_FILE")"
  else
    echo "No previous revision recorded at $PREV_FILE; pass a git ref explicitly." >&2
    exit 2
  fi
fi

CURRENT="$(git rev-parse --short=12 HEAD)"
echo "==> Rolling back from $CURRENT to $TARGET"
git fetch --all --prune
git checkout --detach "$TARGET"
corepack enable >/dev/null 2>&1 || true
pnpm install --frozen-lockfile
pnpm --filter @news/shared build
pnpm --filter @news/api build
pnpm --filter @news/worker build
pnpm --filter @news/web build
# Do NOT automatically revert migrations: schema changes are not always
# reversible. If the previous release predates a migration, restore its
# database backup first, then restart:
#   sudo -u newsportal infra/restore.sh storage/backups/<STAMP> --yes
if command -v systemctl >/dev/null && systemctl list-unit-files news-portal.target >/dev/null 2>&1; then
  sudo systemctl daemon-reload
  sudo systemctl restart news-portal.target
  sleep 3
  curl -fsS http://127.0.0.1:4000/health >/dev/null && echo "==> API health OK"
fi
echo "==> Rolled back working tree to $TARGET (detached HEAD). Re-checkout the release branch when fixed."
