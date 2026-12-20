-- SEC-03: posts_before_insert enforced the link cap / new-account hold only on INSERT. FIXED in 0015 (posts_b_revision).
\ir _lib.sql
select pg_temp.mkuser(9020, 0);
select id as tid from threads where hidden_at is null and deleted_at is null and not locked and not is_legacy limit 1 \gset
set role authenticated; select pg_temp.as_(9020);
insert into posts(thread_id, author_id, body) values (:'tid', pg_temp.uid(9020), 'hello there everyone') returning id \gset p_
select 'edit to 60 links (expect SP001)' as note, pg_temp.errcode($q$update posts set body = (select string_agg('http://buy-pills'||g||'.example',' ') from generate_series(1,60) g) where id = '$q$ || :'p_id' || $q$'$q$) as result;
select 'edit to 5 links (expect held)' as note, pg_temp.errcode($q$update posts set body = (select string_agg('http://buy-pills'||g||'.example',' ') from generate_series(1,5) g) where id = '$q$ || :'p_id' || $q$'$q$) as result;
reset role;
select pg_temp.verdict('SEC-03',
  (select hidden_at is not null and (select count(*) from regexp_matches(body,'https?://','g')) = 5 from posts where id=:'p_id'),
  'over-cap edit rejected; 5-link edit by a new account is held (hidden_at set)');
