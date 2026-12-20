-- SEC-06: task_done / update_posted credit used to be farmable alone. FIXED in 0015: needs a second team member, a task
-- not created by the assignee, a daily cap, and one update credit per author per project per week.
\ir _lib.sql
select pg_temp.mkuser(9050, 0), pg_temp.mkuser(9051, 0);
set role authenticated; select pg_temp.as_(9050);
select create_project('Self credit repro','summary for repro','body','self-credit','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
insert into tasks(project_id,created_by,assignee_id,title) select :'pid', pg_temp.uid(9050), pg_temp.uid(9050), 'task '||g from generate_series(1,20) g;
update tasks set status='done' where project_id=:'pid';
reset role;
select pg_temp.verdict('SEC-06a', (select contribution_count = 0 from users where id=pg_temp.uid(9050)), 'solo self-assigned tasks earn nothing');
-- two-person project: a task created by the manager for another member is credited (feature intact)
insert into team_members(project_id,user_id,role_label) values (:'pid', pg_temp.uid(9051), 'Contributor');
set role authenticated; select pg_temp.as_(9050);
insert into tasks(project_id,created_by,assignee_id,title) values (:'pid', pg_temp.uid(9050), pg_temp.uid(9051), 'real task');
select pg_temp.as_(9051);
update tasks set status='done' where project_id=:'pid' and assignee_id = pg_temp.uid(9051);
reset role;
select pg_temp.verdict('SEC-06b-control', (select contribution_count = 1 from users where id=pg_temp.uid(9051)), 'task assigned by someone else and finished is still credited');
-- the same member self-creates and self-closes 10 more tasks: no extra credit
set role authenticated; select pg_temp.as_(9051);
insert into tasks(project_id,created_by,assignee_id,title) select :'pid', pg_temp.uid(9051), pg_temp.uid(9051), 'own task '||g from generate_series(1,10) g;
update tasks set status='done' where project_id=:'pid' and created_by = pg_temp.uid(9051);
reset role;
select pg_temp.verdict('SEC-06c', (select contribution_count = 1 from users where id=pg_temp.uid(9051)), 'self-created tasks of a team member earn nothing');
