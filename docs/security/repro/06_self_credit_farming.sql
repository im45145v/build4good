-- SEC-06: add_contribution forbids self-credit, but task_done / update_posted ledger triggers credit the actor with no
-- independent confirmation: create a task assigned to yourself and mark it done -> contributions row + contribution_count++.
\ir _lib.sql
select pg_temp.mkuser(9050, 0);
set role authenticated; select pg_temp.as_(9050);
select create_project('Self credit repro','summary for repro','body','self-credit','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
insert into tasks(project_id,created_by,assignee_id,title) select :'pid', pg_temp.uid(9050), pg_temp.uid(9050), 'task '||g from generate_series(1,20) g;
update tasks set status='done' where project_id=:'pid';
reset role;
select 'VULNERABLE if contribution_count = 20' as expect, contribution_count from users where id=pg_temp.uid(9050);
select kind, count(*), sum(weight) from contributions where user_id=pg_temp.uid(9050) group by 1;
