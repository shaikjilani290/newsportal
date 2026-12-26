#!/usr/bin/env bash
# Non-Docker VPS release: install, build, migrate, restart. Safe to re-run.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
BRANCH="${DEPLOY_BRANCH:-main}"
echo "==> Deploying $BRANCH in $ROOT"
git fetch --all --prune
PREV_REV="$(git rev-parse HEAD)"
git checkout "$BRANCH"
git pull --ff-only
mkdir -p "$ROOT/.deploy"
echo "$PREV_REV" > "$ROOT/.deploy/previous"
corepack enable >/dev/null 2>&1 || true
pnpm install --frozen-lockfile
pnpm --filter @news/shared build
pnpm --filter @news/api build
pnpm --filter @news/worker build
pnpm --filter @news/web build
pnpm --filter @news/api migration:run
if command -v systemctl >/dev/null; then
  sudo systemctl daemon-reload
  sudo systemctl restart news-portal.target
  sudo systemctl --no-pager --lines=20 status news-portal.target || true
fi
echo "==> Release complete"
