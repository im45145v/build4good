. /tmp/claude-0/s/730401058765/scratchpad/dm/lib.sh
M=/home/user/build4good/supabase/migrations
T=/home/user/build4good/docs/architecture/tests
psql_c postgres "-c 'drop database if exists aidb' -c 'create database aidb'" >/dev/null
psql_f aidb $T/stub.sql "-v ON_ERROR_STOP=1" | head -3
for f in $M/000{1,2,3,4}_*.sql /home/user/build4good/supabase/seed.sql $M/000{5,6,7,8,9}_*.sql $M/00{10,11}_*.sql; do echo "== $f"; psql_f aidb $f "-v ON_ERROR_STOP=1" | head -5; done
psql_f aidb $T/harness.sql | head -3
psql_f aidb $T/setup.sql "-v ON_ERROR_STOP=1" | head -3
