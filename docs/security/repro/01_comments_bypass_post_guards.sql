-- SEC-01: legacy public.comments INSERT used to be exposed to PostgREST and mirrored into public.posts with
-- app.skip_post_guards = on (no link cap, no new-account hold, no duplicate check). FIXED in 0015: clients cannot INSERT.
\ir _lib.sql
select pg_temp.mkuser(9001, 0);                       -- brand-new (trust 0) attacker
select id as pid from projects where hidden_at is null limit 1 \gset
set role authenticated; select pg_temp.as_(9001);
select id as tid from threads where project_id = :'pid' and not is_legacy and not locked and hidden_at is null limit 1 \gset
select 'guarded path (expect SP001)' as note,
  pg_temp.errcode($q$insert into posts(thread_id, author_id, body)
    select '$q$ || :'tid' || $q$', pg_temp.uid(9001), string_agg('http://spam'||g||'.example',' ') from generate_series(1,40) g$q$) as result;
select 'legacy comments path' as note,
  pg_temp.errcode($q$insert into comments(project_id, user_id, body)
    select '$q$ || :'pid' || $q$', pg_temp.uid(9001), string_agg('http://spam'||g||'.example',' ') from generate_series(1,40) g$q$) as result;
select pg_temp.errcode($q$delete from comments where user_id = pg_temp.uid(9001)$q$) as delete_result;
reset role;
select pg_temp.verdict('SEC-01',
  not has_table_privilege('authenticated','public.comments','INSERT')
  and not exists (select 1 from comments where user_id = pg_temp.uid(9001))
  and not exists (select 1 from posts where author_id = pg_temp.uid(9001)),
  'authenticated has no INSERT on comments; no spam post landed');
