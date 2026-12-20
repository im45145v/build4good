-- SEC-10/SEC-13/SEC-12/SEC-14: privacy and information exposure for anon.
\ir _lib.sql
select pg_temp.mkuser(9090, 1);
update users set is_discoverable = false, bio = 'private bio', location = 'Secret City', links='[{"label":"x","url":"https://example.com"}]' where id = pg_temp.uid(9090);
set role anon;
select 'SEC-10 VULNERABLE: non-discoverable profile readable by anon' as note, handle, bio, location, links from users where id = pg_temp.uid(9090);
select 'SEC-13 admin/moderator flags public' as note, handle, is_admin, is_moderator from users where is_admin or is_moderator;
select 'SEC-12 hot_threads_mv readable by anon (no RLS)' as note, count(*) from hot_threads_mv;
reset role;
-- SEC-12 stale hidden thread ids remain in the matview until the next */5 cron refresh
select thread_id as t from hot_threads_mv limit 1 \gset
update threads set hidden_at = now(), hidden_reason='test' where id = :'t';
set role anon;
select 'SEC-12 hidden thread still listed in matview' as note, thread_id, project_id from hot_threads_mv where thread_id = :'t';
select 'hot_threads() RPC correctly hides it' as note, count(*) from hot_threads(50) where thread_id = :'t';
reset role;
update threads set hidden_at = null, hidden_reason = null where id = :'t';
-- SEC-14 avatar_url is unconstrained
set role authenticated; select pg_temp.as_(9090);
update users set avatar_url = 'https://tracker.attacker.example/pixel.gif?u=1' where id = pg_temp.uid(9090);
update users set avatar_url = 'data:image/svg+xml;base64,' || repeat('A', 200000) where id = pg_temp.uid(9090);
reset role;
select 'SEC-14 VULNERABLE if length > 1000' as expect, length(avatar_url) from users where id = pg_temp.uid(9090);
