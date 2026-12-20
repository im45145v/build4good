#!/usr/bin/env bash
# db-up.sh <N> : (re)create database b4g_N, apply stub + all migrations + seed.
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
LOG="$LOGS/db-$N.log"; : > "$LOG"
q() { su postgres -c "psql -p $PGPORT -d postgres -q -v ON_ERROR_STOP=1 -c \"$1\"" >>"$LOG" 2>&1; }
q "select pg_terminate_backend(pid) from pg_stat_activity where datname='$DB'"
q "drop database if exists $DB"
q "create database $DB"
apply() { echo "== $1" | tee -a "$LOG"; psql_db "$DB" < "$1" >>"$LOG" 2>&1 || { echo "FAILED: $1 (see $LOG)"; tail -5 "$LOG"; FAIL=1; }; }
FAIL=0
apply "$E2E_SRC/stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do apply "$f"; done
apply "$ROOT/supabase/seed.sql"
# harness-only: make sure PostgREST's authenticator can see everything via role grants
psql_db "$DB" <<<"notify pgrst, 'reload schema';" >>"$LOG" 2>&1
[ "$FAIL" = 0 ] && echo "db $DB ready" || { echo "db $DB had errors"; exit 1; }
