-- SEC-02: trust level 1 is self-service (headline + any skill + 24h, no posts needed). Three such accounts older than
-- 3 days auto-hide ANY thread/post/need/update by a trust<3 author via flags_after_insert.
\ir _lib.sql
select pg_temp.mkuser(9010, 0), pg_temp.mkuser(9011, 1), pg_temp.mkuser(9012, 1), pg_temp.mkuser(9013, 1), pg_temp.mkuser(9014, 1);
select 'trust level of a zero-post sockpuppet (headline+skill, 40d old)' as note, trust_level from users where id = pg_temp.uid(9011);
-- victim (new honest user) opens a thread
select id as pid from projects where hidden_at is null and status = 'active' limit 1 \gset
set role authenticated; select pg_temp.as_(9010);
select create_thread(:'pid','question','An honest question','How should I model this?',null,'{}'::jsonb,'{}'::text[]) as tid \gset
reset role;
select id as postid from posts where thread_id = :'tid' and is_op \gset
-- three sockpuppets report it
set role authenticated;
select pg_temp.as_(9011); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9011),'x','spam');
select pg_temp.as_(9012); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9012),'x','spam');
select pg_temp.as_(9013); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9013),'x','spam');
reset role;
select 'VULNERABLE if hidden' as expect, (select hidden_at is not null from posts where id=:'postid') as post_hidden,
       (select hidden_at is not null from threads where id=:'tid') as thread_hidden,
       (select hidden_reason from posts where id=:'postid') as reason;
