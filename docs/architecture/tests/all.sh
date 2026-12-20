. /tmp/claude-0/s/730401058765/scratchpad/dm/lib.sh
bash $D/base.sh || exit 1
bash $D/ap.sh $A/000{5,6,7,8,9}_*.proposed.sql $A/0010_*.proposed.sql
psql_f dm $D/harness.sql | head -3
psql_f dm $D/setup.sql "-v ON_ERROR_STOP=1" | head -3
for t in "$@"; do psql_f dm $D/$t | grep -E "ERROR|FATAL" | head -10; done
psql_c dm "-c \"select section,name,detail from tt.results where not pass\""
psql_c dm "-c \"select count(*) filter (where pass) pass, count(*) filter (where not pass) fail from tt.results\""
