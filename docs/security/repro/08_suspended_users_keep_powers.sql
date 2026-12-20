-- SEC-08: (a) continue_project has no can_participate()/trust check: a suspended user becomes maintainer of any project that has been
-- archived for 7 days. (b) can_participate() is not part of can_manage_project(), so a suspended/muted maintainer keeps
-- add_team_member / set_project_webhook / respond_to_offer / project_roles grants.
\ir _lib.sql
select pg_temp.mkuser(9070, 0), pg_temp.mkuser(9071, 0);
set role authenticated; select pg_temp.as_(9070);
select create_project('Archived repro','summary for repro','body','archived-repro','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
reset role;
update projects set status='archived', updated_at = now() - interval '10 days' where id=:'pid';
update activity_log set created_at = now() - interval '10 days' where project_id=:'pid' and action='status_changed';
insert into user_sanctions(user_id,kind,reason,created_by) values (pg_temp.uid(9071),'suspend','abuse',pg_temp.uid(3)), (pg_temp.uid(9070),'suspend','abuse',pg_temp.uid(3));
set role authenticated; select pg_temp.as_(9071);
select 'can_participate (expect f)' as note, can_participate();
select continue_project(:'pid');
reset role;
select 'VULNERABLE if suspended user is maintainer' as expect, status from projects where id=:'pid';
select user_id, role from project_roles where project_id=:'pid' and user_id=pg_temp.uid(9071);
-- (b) the suspended proposer 9070 can still manage
set role authenticated; select pg_temp.as_(9070);
select add_team_member(:'pid', pg_temp.uid(9071), 'still works while suspended', null);
select set_project_webhook(:'pid', 'https://discord.com/api/webhooks/1/x');
reset role;
