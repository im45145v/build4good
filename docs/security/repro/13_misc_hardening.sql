-- SEC-20 items fixed in 0015: look-alike reserved handles, sanction_user bounds, per-recipient notification cap.
\ir _lib.sql
select pg_temp.mkuser(9120, 0);
reset role;
set role authenticated; select pg_temp.as_(9120);
select pg_temp.errcode($q$update users set handle = 'adm1n' where id = pg_temp.uid(9120)$q$) as h1 \gset
select pg_temp.errcode($q$update users set handle = 'm0derator' where id = pg_temp.uid(9120)$q$) as h2 \gset
select pg_temp.errcode($q$update users set handle = 'adm-in' where id = pg_temp.uid(9120)$q$) as h3 \gset
select pg_temp.errcode($q$update users set handle = 'plainname9120' where id = pg_temp.uid(9120)$q$) as h_ok \gset
reset role;
select pg_temp.verdict('SEC-20a-handles', :'h1' like '22023%' and :'h2' like '22023%' and :'h3' like '22023%' and :'h_ok' = 'OK', 'look-alike reserved handles rejected; normal handles still allowed');
set role authenticated; select pg_temp.as_(2);   -- grace, moderator
select pg_temp.errcode($q$select sanction_user(pg_temp.uid(9120),'mute',-5,'x')$q$) as neg \gset
select pg_temp.errcode($q$select sanction_user(pg_temp.uid(9120),'mute',100000,'x')$q$) as huge \gset
reset role;
select pg_temp.verdict('SEC-20b-sanction-days', :'neg' like '22023%' and :'huge' like '22023%', 'sanction durations outside 1..365 days rejected');
-- notification cap: 70 notifications to one user in an hour -> only 60 land (moderation notices exempt)
insert into notifications(user_id, type, data) select pg_temp.uid(9120), 'mention', '{}' from generate_series(1,60);
select notify(pg_temp.uid(9120), 'mention', pg_temp.uid(3), null, null, null, null, '{}', 'k1');
select notify(pg_temp.uid(9120), 'moderation', pg_temp.uid(3), null, null, null, null, '{}', 'k2');
select pg_temp.verdict('SEC-20c-notify-cap',
  (select count(*) from notifications where user_id = pg_temp.uid(9120) and type='mention') = 60
  and exists (select 1 from notifications where user_id = pg_temp.uid(9120) and type='moderation'),
  'per-recipient cap of 60/hour; moderation notices exempt');
