#!/usr/bin/env bash
# Shared settings for the e2e harness. Source me: `. "$(dirname "$0")/common.sh"`.
E2E_SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$E2E_SRC/../.." && pwd)"
# Scratch area (bin, logs, pids, app copies). Override with E2E_HOME.
E2E_HOME="${E2E_HOME:-/tmp/claude-0/s/730401058765/scratchpad/e2e}"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
PGPORT="${PGPORT:-5432}"
N="${1:-0}"
if ! [[ "$N" =~ ^[0-9]$ ]]; then echo "instance N must be 0..9" >&2; exit 2; fi
DB="b4g_$N"
PGRST_PORT=$((3100 + N * 10))
GW_PORT=$((3101 + N * 10))
APP_PORT=$((3102 + N * 10))
LOGS="$E2E_HOME/logs"; PIDS="$E2E_HOME/pids"; BIN="$E2E_HOME/bin"
mkdir -p "$LOGS" "$PIDS" "$BIN"
# Fixed dev-only secret (>=32 chars). NEVER use anywhere real.
export E2E_JWT_SECRET="${E2E_JWT_SECRET:-e2e-dev-jwt-secret-0123456789-abcdefghijklmnop}"
psql_db() { su postgres -c "psql -p $PGPORT -d $1 -q -v ON_ERROR_STOP=1" ; }
