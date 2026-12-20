-- SEC-08: suspended/muted users kept management powers and could take over archived ideas. FIXED in 0015:
-- can_manage_project() includes can_participate(); continue_project checks standing and trust.
\ir _lib.sql
select pg_temp.mkuser(9070, 0), pg_temp.mkuser(9071, 0), pg_temp.mkuser(9072, 0);
set role authenticated; select pg_temp.as_(9070);
select create_project('Archived repro','summary for repro','body','archived-repro','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
reset role;
update projects set status='archived', updated_at = now() - interval '10 days' where id=:'pid';
update activity_log set created_at = now() - interval '10 days' where project_id=:'pid' and action='status_changed';
insert into user_sanctions(user_id,kind,reason,created_by) values (pg_temp.uid(9071),'suspend','abuse',pg_temp.uid(3)), (pg_temp.uid(9070),'suspend','abuse',pg_temp.uid(3));
set role authenticated; select pg_temp.as_(9071);
select 'suspended takeover' as note, pg_temp.errcode($q$select continue_project('$q$ || :'pid' || $q$')$q$) as result;
select pg_temp.as_(9072);
select 'unestablished (trust 0) takeover' as note, pg_temp.errcode($q$select continue_project('$q$ || :'pid' || $q$')$q$) as result;
select pg_temp.as_(9070);
select 'suspended proposer: add member' as note, pg_temp.errcode($q$select add_team_member('$q$ || :'pid' || $q$', pg_temp.uid(9071), 'x', null)$q$) as result;
select 'suspended proposer: webhook' as note, pg_temp.errcode($q$select set_project_webhook('$q$ || :'pid' || $q$', 'https://discord.com/api/webhooks/1/x')$q$) as result;
select 'suspended proposer: can_manage_project' as note, can_manage_project(:'pid');
reset role;
select pg_temp.verdict('SEC-08',
  (select status = 'archived' from projects where id=:'pid')
  and not exists (select 1 from project_roles where project_id=:'pid' and user_id in (pg_temp.uid(9071), pg_temp.uid(9072)))
  and (select discord_webhook_url is null from projects where id=:'pid'),
  'suspended and unestablished users cannot take over or manage');
