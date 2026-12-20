#!/usr/bin/env bash
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
f="$PIDS/app-$N.pid"
if [ -f "$f" ]; then pid=$(cat "$f"); pkill -P "$pid" 2>/dev/null; kill "$pid" 2>/dev/null; rm -f "$f"; fi
# next spawns next-server as a child listening on the port; make sure it is gone
fuser -k $APP_PORT/tcp >/dev/null 2>&1 || true
echo "app $N down"
