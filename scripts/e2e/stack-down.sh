#!/usr/bin/env bash
# stack-down.sh <N> : stop PostgREST + gateway for instance N (only pids we recorded).
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
for k in postgrest gateway; do
  f="$PIDS/$k-$N.pid"; [ -f "$f" ] && { kill "$(cat "$f")" 2>/dev/null; rm -f "$f"; }
done
echo "stack $N down"
