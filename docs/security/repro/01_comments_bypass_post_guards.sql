-- SEC-01: legacy public.comments INSERT is still exposed to PostgREST and is mirrored into public.posts with
-- app.skip_post_guards = on: no link cap, no new-account link hold, no duplicate check, no scaled rate limit.
\ir _lib.sql
select pg_temp.mkuser(9001, 0);                       -- brand-new (trust 0) attacker
select id as pid from projects where hidden_at is null limit 1 \gset
set role authenticated; select pg_temp.as_(9001);
-- (a) same thing through the guarded path is rejected (>10 links => SP001)
select id as tid from threads where project_id = :'pid' and not is_legacy and not locked and hidden_at is null limit 1 \gset
select 'expect SP001 error below';
insert into posts(thread_id, author_id, body)
  select :'tid', pg_temp.uid(9001), string_agg('http://spam'||g||'.example',' ') from generate_series(1,40) g;
-- (b) via comments: accepted
insert into comments(project_id, user_id, body)
  select :'pid', pg_temp.uid(9001), string_agg('http://spam'||g||'.example',' ') from generate_series(1,40) g returning id \gset c_
insert into comments(project_id, user_id, body) values (:'pid', pg_temp.uid(9001), 'dup body'), (:'pid', pg_temp.uid(9001), 'dup body');
reset role;
select 'VULNERABLE if hidden_at is null and links=40' as expect, hidden_at, (select count(*) from regexp_matches(body,'https?://','g')) as links
  from posts where id = :'c_id';
select 'VULNERABLE if dup_count=2' as expect, count(*) as dup_count from posts where body = 'dup body' and author_id = pg_temp.uid(9001);
