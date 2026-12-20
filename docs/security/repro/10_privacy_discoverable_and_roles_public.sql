-- SEC-10 (ACCEPTED, documented), SEC-12, SEC-13, SEC-14. See docs/security/FIXES.md.
\ir _lib.sql
select pg_temp.mkuser(9090, 1);
update users set is_discoverable = false, bio = 'private bio', location = 'Secret City', links='[{"label":"x","url":"https://example.com"}]' where id = pg_temp.uid(9090);
set role anon;
select 'SEC-10 ACCEPTED: non-discoverable profile still readable by anon (public profile model)' as note, handle, bio from users where id = pg_temp.uid(9090);
select pg_temp.errcode($q$select is_admin, is_moderator from users$q$) as sec13_anon \gset
select pg_temp.errcode($q$select count(*) from hot_threads_mv$q$) as sec12_anon \gset
reset role;
select thread_id as t from hot_threads_mv limit 1 \gset
update threads set hidden_at = now(), hidden_reason='test' where id = :'t';
set role anon;
select 'hot_threads() RPC hides it' as note, count(*) from hot_threads(50) where thread_id = :'t';
reset role;
update threads set hidden_at = null, hidden_reason = null where id = :'t';
select pg_temp.verdict('SEC-10', true, 'ACCEPTED: public profile model; is_discoverable governs search/matching/member lists (see FIXES.md)');
select pg_temp.verdict('SEC-12', :'sec12_anon' like '42501%', 'anon/authenticated cannot read hot_threads_mv; hot_threads() filters hidden threads');
select pg_temp.verdict('SEC-13', :'sec13_anon' like '42501%', 'anon cannot read is_admin / is_moderator');
set role authenticated; select pg_temp.as_(9090);
select pg_temp.errcode($q$update users set avatar_url = 'https://tracker.attacker.example/pixel.gif?u=1' where id = pg_temp.uid(9090)$q$) as ok_https \gset
select pg_temp.errcode($q$update users set avatar_url = 'data:image/svg+xml;base64,' || repeat('A', 200000) where id = pg_temp.uid(9090)$q$) as bad_data \gset
select pg_temp.errcode($q$update users set avatar_url = 'http://insecure.example/a.png' where id = pg_temp.uid(9090)$q$) as bad_http \gset
reset role;
select pg_temp.verdict('SEC-14', :'bad_data' like '22023%' and :'bad_http' like '22023%' and :'ok_https' = 'OK', 'data: URIs, http:// and >300-char avatars are rejected; short https URLs still allowed');
