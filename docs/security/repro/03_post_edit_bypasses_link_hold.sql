-- SEC-03: posts_before_insert enforces link cap (>10 reject, >2 hold for trust 0) but UPDATE (edit) has no such check.
\ir _lib.sql
select pg_temp.mkuser(9020, 0);
select id as tid from threads where hidden_at is null and deleted_at is null and not locked and not is_legacy limit 1 \gset
set role authenticated; select pg_temp.as_(9020);
insert into posts(thread_id, author_id, body) values (:'tid', pg_temp.uid(9020), 'hello there everyone') returning id \gset p_
update posts set body = (select string_agg('http://buy-pills'||g||'.example',' ') from generate_series(1,60) g) where id = :'p_id';
reset role;
select 'VULNERABLE if hidden_at is null' as expect, hidden_at, (select count(*) from regexp_matches(body,'https?://','g')) links from posts where id=:'p_id';
