. /tmp/claude-0/s/730401058765/scratchpad/dm/lib.sh
psql_c postgres "-c 'drop database if exists dm' -c 'create database dm'" >/dev/null
psql_f dm $D/stub.sql "-v ON_ERROR_STOP=1"
for f in /home/user/build4good/supabase/migrations/000{1,2,3,4}_*.sql /home/user/build4good/supabase/seed.sql; do psql_f dm $f "-v ON_ERROR_STOP=1" | head -3; done
echo base ok
