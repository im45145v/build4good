-- SEC-07: ai_begin_run is callable directly by any participant (trust 0). It creates a queued run for any ai_enabled project
-- with ANY lens string and no job is ever executed, but it takes the 3-minute 'ai_busy' lock and counts toward
-- per_project_daily_runs (default 6), so legitimate incubations are locked out for the day.
\ir _lib.sql
select pg_temp.mkuser(9060, 0);
update projects set ai_enabled = true where slug = 'street-dog-feeding';
select id as pid from projects where slug = 'street-dog-feeding' \gset
delete from ai_runs where project_id = :'pid';
set role authenticated; select pg_temp.as_(9060);
select ai_begin_run(:'pid','lens',array['not_a_real_lens']);          -- accepted: arbitrary lens string
select 'expect ai_busy error next';
select ai_begin_run(:'pid','lens',array['architect']);
reset role;
-- simulate 3 min passing 5 more times (attacker just waits): fill the per-project daily quota
update ai_runs set created_at = now() - interval '5 minutes' where project_id = :'pid';
insert into ai_runs(project_id, triggered_by, kind, lens, status, created_at)
  select :'pid', pg_temp.uid(9060), 'lens', 'x', 'queued', now() - interval '4 minutes' from generate_series(1,5);
update ai_runs set created_at = now() - interval '5 minutes' where project_id = :'pid';
select 'runs today for project' as note, count(*) from ai_runs where project_id=:'pid' and parent_run_id is null and created_at > now() - interval '1 day';
-- now a legitimate maintainer cannot incubate:
select proposer_id as owner from projects where id=:'pid' \gset
set role authenticated; select set_config('request.jwt.claim.sub', :'owner', false);
select 'VULNERABLE if RL001 rate_limited' as expect;
select ai_begin_run(:'pid','incubation',array['architect','feasibility']);
reset role;
update projects set ai_enabled = false where slug = 'street-dog-feeding';
