#!/usr/bin/env bash
# run-all.sh <N> : fresh db + stack + production app, lint + rls-probe + full crawl + actions, then print the report.
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
export NO_PROXY=127.0.0.1,localhost
"$E2E_SRC/stack-down.sh" "$N"; "$E2E_SRC/db-up.sh" "$N" | tail -n 1; "$E2E_SRC/stack-up.sh" "$N"; "$E2E_SRC/app-up.sh" "$N" || exit 1
node "$E2E_SRC/lint-queries.mjs" "$N"
node "$E2E_SRC/rls-probe.mjs" "$N"
node "$E2E_SRC/crawl.mjs" "$N"            # crawl (all personas) then actions
node "$E2E_SRC/report.mjs" "$N" > "$LOGS/report-$N.md" && echo "report: $LOGS/report-$N.md"
