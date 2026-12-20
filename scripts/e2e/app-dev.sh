#!/usr/bin/env bash
# app-dev.sh <N> [workdir] : same as app-up.sh but `next dev` (no build; slower per-page, faster iteration).
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
WORK="$("$E2E_SRC/app-sync.sh" "$N" "${2:-}" | tail -1)"
"$E2E_SRC/app-down.sh" "$N" >/dev/null 2>&1
cd "$WORK"
nohup npx next dev -p $APP_PORT -H 127.0.0.1 >"$LOGS/app-$N.log" 2>&1 & echo $! >"$PIDS/app-$N.pid"
for i in $(seq 1 120); do curl -s -o /dev/null "http://127.0.0.1:$APP_PORT/api/health" && { echo "app(dev) $N up: http://127.0.0.1:$APP_PORT"; exit 0; }; sleep 0.5; done
echo "app failed to start"; tail -20 "$LOGS/app-$N.log"; exit 1
