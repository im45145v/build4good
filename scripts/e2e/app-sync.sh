#!/usr/bin/env bash
# app-sync.sh <N> [workdir] : copy the repo into the workdir (keeps .next + hard-linked node_modules), write .env.local.
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
WORK="${2:-$E2E_HOME/app-$N}"
mkdir -p "$WORK"
# wipe previous sources (but keep build cache + deps), then copy fresh
find "$WORK" -mindepth 1 -maxdepth 1 ! -name .next ! -name node_modules ! -name .env.local -exec rm -rf {} +
( cd "$ROOT" && tar --exclude=./node_modules --exclude=./.next --exclude=./.open-next --exclude=./.git \
    --exclude=./.env.local --exclude=./tsconfig.tsbuildinfo -cf - . ) | tar -xf - -C "$WORK"
# hard-link copy (Turbopack refuses a node_modules symlink pointing outside the workspace root)
if [ ! -d "$WORK/node_modules" ] || [ -L "$WORK/node_modules" ] || [ "$(cd "$ROOT/node_modules" && find . -maxdepth 2 -not -path "./.bin/*" | sort | md5sum)" != "$(cd "$WORK/node_modules" && find . -maxdepth 2 -not -path "./.bin/*" | sort | md5sum)" ]; then
  echo "refreshing hard-linked node_modules" >&2; rm -rf "$WORK/node_modules"; cp -al "$ROOT/node_modules" "$WORK/node_modules"
fi
ANON=$(node "$E2E_SRC/mint-jwt.mjs" anon); SVC=$(node "$E2E_SRC/mint-jwt.mjs" service_role)
cat > "$WORK/.env.local" <<ENV
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:$GW_PORT
NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON
SUPABASE_SERVICE_ROLE_KEY=$SVC
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:$APP_PORT
SMTP_MODE=console
AI_PROVIDER=mock
ENV
echo "$WORK"
