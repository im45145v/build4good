#!/usr/bin/env bash
# stack-up.sh <N> : start PostgREST (3100+N*10) and the gateway (3101+N*10) for database b4g_N.
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
"$E2E_SRC/stack-down.sh" "$N" >/dev/null 2>&1
[ -x "$BIN/postgrest" ] || cp /tmp/claude-0/s/730401058765/scratchpad/pgrst/postgrest "$BIN/postgrest" || { echo "need postgrest binary in $BIN"; exit 1; }
cat > "$E2E_HOME/postgrest-$N.conf" <<CONF
db-uri = "postgres://authenticator:authenticator@127.0.0.1:$PGPORT/$DB"
db-schemas = "public"
db-anon-role = "anon"
db-extra-search-path = "public, extensions"
jwt-secret = "$E2E_JWT_SECRET"
server-host = "127.0.0.1"
server-port = $PGRST_PORT
db-pool = 10
log-level = "warn"
CONF
# authenticator needs password auth over TCP: pg_hba on this cluster may be peer/trust; test it.
nohup "$BIN/postgrest" "$E2E_HOME/postgrest-$N.conf" >"$LOGS/postgrest-$N.log" 2>&1 & echo $! >"$PIDS/postgrest-$N.pid"
nohup node "$E2E_SRC/gateway.mjs" --port $GW_PORT --pgrst $PGRST_PORT --db "$DB" --pgport "$PGPORT" --log "$LOGS/gateway-$N.jsonl" >"$LOGS/gateway-$N.out" 2>&1 & echo $! >"$PIDS/gateway-$N.pid"
for i in $(seq 1 40); do
  if curl -sf "http://127.0.0.1:$GW_PORT/__e2e/health" >/dev/null && curl -s -o /dev/null "http://127.0.0.1:$PGRST_PORT/"; then
    echo "stack $N up: postgrest :$PGRST_PORT gateway :$GW_PORT"; exit 0; fi
  sleep 0.5
done
echo "stack $N failed to start"; tail -5 "$LOGS/postgrest-$N.log" "$LOGS/gateway-$N.out"; exit 1
