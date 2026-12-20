#!/usr/bin/env bash
# app-up.sh <N> [workdir] : production build (`next build`) + `next start` on 3102+N*10.
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
WORK="$("$E2E_SRC/app-sync.sh" "$N" "${2:-}" | tail -1)"
"$E2E_SRC/app-down.sh" "$N" >/dev/null 2>&1
cd "$WORK"
echo "building in $WORK (log: $LOGS/app-build-$N.log)"
npx next build >"$LOGS/app-build-$N.log" 2>&1 || { echo "BUILD FAILED"; tail -30 "$LOGS/app-build-$N.log"; exit 1; }
nohup npx next start -p $APP_PORT -H 127.0.0.1 >"$LOGS/app-$N.log" 2>&1 & echo $! >"$PIDS/app-$N.pid"
for i in $(seq 1 60); do curl -s -o /dev/null "http://127.0.0.1:$APP_PORT/api/health" && { echo "app $N up: http://127.0.0.1:$APP_PORT"; exit 0; }; sleep 0.5; done
echo "app failed to start"; tail -20 "$LOGS/app-$N.log"; exit 1
