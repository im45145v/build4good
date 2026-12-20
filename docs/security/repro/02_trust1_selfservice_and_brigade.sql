-- SEC-02: trust level 1 used to be self-service (headline + any skill + 24h) and 3 such sockpuppets could auto-hide
-- ANY thread/post by a trust<3 author. FIXED in 0015: level 1 needs >= 3 visible posts in >= 2 threads; an auto-hold
-- needs 4 QUALIFIED reporters (trust>=1, >7 days, >=3 posts, <2 dismissed reports) or one moderator.
\ir _lib.sql
select pg_temp.mkuser(9010, 0), pg_temp.mkuser(9011, 1), pg_temp.mkuser(9012, 1), pg_temp.mkuser(9013, 1), pg_temp.mkuser(9014, 1), pg_temp.mkuser(9015, 1);
select 'trust level of a zero-post sockpuppet (headline+skill, 40d old); expect 0' as note, trust_level from users where id = pg_temp.uid(9011);
select id as pid from projects where hidden_at is null and status = 'active' limit 1 \gset
set role authenticated; select pg_temp.as_(9010);
select create_thread(:'pid','question','An honest question','How should I model this?',null,'{}'::jsonb,'{}'::text[]) as tid \gset
reset role;
select id as postid from posts where thread_id = :'tid' and is_op \gset
-- (A) five profile-only sockpuppets report: they are trust 0, so nothing counts
set role authenticated;
select pg_temp.as_(9011); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9011),'x','spam');
select pg_temp.as_(9012); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9012),'x','spam');
select pg_temp.as_(9013); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9013),'x','spam');
select pg_temp.as_(9014); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9014),'x','spam');
reset role;
select pg_temp.verdict('SEC-02a', (select hidden_at is null from posts where id=:'postid'),
  'profile-only sockpuppets cannot unlock trust 1 or hide content') ;
-- (B) the same accounts forced to trust 1 but with no history still do not count
update users set trust_level = 1 where id in (pg_temp.uid(9011),pg_temp.uid(9012),pg_temp.uid(9013),pg_temp.uid(9014),pg_temp.uid(9015));
set role authenticated; select pg_temp.as_(9015); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9015),'x','spam');
reset role;
select pg_temp.verdict('SEC-02b', (select hidden_at is null from posts where id=:'postid'),
  'trust-1 accounts without >= 3 posts and 7 days of history are not counted as reporters');
-- (C) positive control: four genuinely established reporters still hold the post for moderator review
select pg_temp.promote(n) from generate_series(9011,9015) n;
delete from flags where item_id = :'postid';
set role authenticated;
select pg_temp.as_(9011); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9011),'x','spam');
select pg_temp.as_(9012); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9012),'x','spam');
select pg_temp.as_(9013); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9013),'x','spam');
reset role;
select pg_temp.verdict('SEC-02c-3reports', (select hidden_at is null from posts where id=:'postid'), 'three established reporters are no longer enough');
set role authenticated; select pg_temp.as_(9014); insert into flags(item_type,item_id,user_id,reason,category) values ('post',:'postid',pg_temp.uid(9014),'x','spam');
reset role;
select pg_temp.verdict('SEC-02d-control', (select hidden_at is not null from posts where id=:'postid'), 'four established reporters still trigger the hold (mechanism intact, logged with reporter ids)');
