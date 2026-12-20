#!/usr/bin/env bash
# Builds a fresh scratch database from the repo (stub schema + migrations 0001..latest + seed), re-applies 0015 to prove
# idempotency, then runs every repro and prints PASS (exploit no longer works / control still works) or FAIL per finding.
#   usage: docs/security/repro/run_all.sh [dbname]        (needs `su postgres` access to a local Postgres 16)
set -u
cd "$(dirname "$0")/../../.."
DB="${1:-sec_fix_run}"
PORT="${PGPORT:-5432}"
psql_pg() { su postgres -c "psql -p $PORT $*"; }
echo "== building $DB"
psql_pg "-q -c 'drop database if exists $DB'" 2>/dev/null
psql_pg "-q -c 'create database $DB'" || exit 2
for f in docs/architecture/tests/stub.sql docs/architecture/tests/harness.sql supabase/migrations/*.sql supabase/seed.sql; do
  su postgres -c "psql -p $PORT -d $DB -q -v ON_ERROR_STOP=1" < "$f" >/dev/null 2>/tmp/run_all_err.$$ || { echo "FAILED applying $f"; head -5 /tmp/run_all_err.$$; exit 2; }
done
echo "== re-applying 0015 (idempotency)"
su postgres -c "psql -p $PORT -d $DB -q -v ON_ERROR_STOP=1" < supabase/migrations/0015_security_fixes.sql >/dev/null 2>/tmp/run_all_err.$$ || { echo "0015 is not idempotent"; head -5 /tmp/run_all_err.$$; exit 2; }

OUT=$(mktemp)
echo "== negative controls (00): every forged write must stay denied"
nc=$(su postgres -c "psql -p $PORT -d $DB -f docs/security/repro/00_negative_controls.sql" 2>&1)
if echo "$nc" | grep -q "REGRESSION\|-> ALLOWED"; then echo "RESULT|00-negative-controls|FAIL|$(echo "$nc" | grep -c 'ALLOWED') control(s) allowed" >> "$OUT"
else echo "RESULT|00-negative-controls|PASS|$(echo "$nc" | grep -c 'denied\|RLS filtered') controls denied/filtered, none allowed" >> "$OUT"; fi
for f in docs/security/repro/0[1-9]_*.sql docs/security/repro/1[0-9]_*.sql; do
  su postgres -c "psql -p $PORT -d $DB -f $f" 2>&1 | grep -E '^ ?RESULT\|' | sed 's/^ //' >> "$OUT"
done
echo
printf '%-26s %-6s %s\n' FINDING STATUS DETAIL
fail=0
while IFS='|' read -r _ id status detail; do
  printf '%-26s %-6s %s\n' "$id" "$status" "$detail"
  [ "$status" = PASS ] || fail=1
done < <(sort "$OUT")
rm -f "$OUT" /tmp/run_all_err.$$
echo
[ $fail = 0 ] && echo "ALL PASS" || echo "SOME FAILED"
exit $fail
