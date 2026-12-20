-- SEC-07: ai_begin_run was callable directly by any participant with any lens string, taking the project lock/quota.
-- FIXED in 0015: lens whitelist, trust >= 1 for non-managers, per-user/project cap, stale queued runs stop counting.
\ir _lib.sql
select pg_temp.mkuser(9060, 0), pg_temp.mkuser(9061, 0);
select pg_temp.promote(9061);
update projects set ai_enabled = true where slug = 'street-dog-feeding';
select id as pid from projects where slug = 'street-dog-feeding' \gset
delete from ai_runs where project_id = :'pid';
select proposer_id as owner from projects where id=:'pid' \gset
set role authenticated; select pg_temp.as_(9060);
select 'trust-0 bogus lens' as note, pg_temp.errcode($q$select ai_begin_run('$q$ || :'pid' || $q$','lens',array['not_a_real_lens'])$q$) as result;
select 'trust-0 valid lens' as note, pg_temp.errcode($q$select ai_begin_run('$q$ || :'pid' || $q$','lens',array['architect'])$q$) as result;
select pg_temp.as_(9061);
select 'trust-1 bogus lens' as note, pg_temp.errcode($q$select ai_begin_run('$q$ || :'pid' || $q$','lens',array['not_a_real_lens'])$q$) as result;
reset role;
select pg_temp.verdict('SEC-07a', (select count(*) = 0 from ai_runs where project_id=:'pid'), 'bogus lens and untrusted callers create no runs');
-- an established participant: first run ok, then per-user cap (2/day) stops lock-and-burn
set role authenticated; select pg_temp.as_(9061);
select pg_temp.errcode($q$select ai_begin_run('$q$ || :'pid' || $q$','lens',array['architect'])$q$) as first_run;
reset role; update ai_runs set created_at = now() - interval '5 minutes', status = 'succeeded' where project_id=:'pid';
set role authenticated; select pg_temp.as_(9061);
select pg_temp.errcode($q$select ai_begin_run('$q$ || :'pid' || $q$','lens',array['feasibility'])$q$) as second_run;
reset role; update ai_runs set created_at = now() - interval '5 minutes', status = 'succeeded' where project_id=:'pid';
set role authenticated; select pg_temp.as_(9061);
select 'third run by the same participant' as note, pg_temp.errcode($q$select ai_begin_run('$q$ || :'pid' || $q$','lens',array['summarizer'])$q$) as result;
reset role;
select pg_temp.verdict('SEC-07b', (select count(*) = 2 from ai_runs where project_id=:'pid'), 'one participant is capped at 2 runs/day per idea');
-- the maintainer is unaffected by that participant
set role authenticated; select set_config('request.jwt.claim.sub', :'owner', false);
select pg_temp.verdict('SEC-07c-control', pg_temp.errcode($q$select ai_begin_run('$q$ || :'pid' || $q$','incubation',array['architect','feasibility'])$q$) = 'OK', 'maintainer can still incubate');
reset role;
delete from ai_runs where project_id=:'pid';
update projects set ai_enabled = false where slug = 'street-dog-feeding';
