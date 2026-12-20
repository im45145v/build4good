-- SEC-15: project_needs.thread_id is client-writable with no same-project check.
\ir _lib.sql
select pg_temp.mkuser(9100, 0);
select id as other_thread, project_id as other_project from threads where hidden_at is null and not is_legacy limit 1 \gset
set role authenticated; select pg_temp.as_(9100);
select create_project('Need link repro','summary for repro','body','need-link-repro','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
select create_need(:'pid','Need link one','description','design') as nid \gset
update project_needs set thread_id = :'other_thread' where id = :'nid';
reset role;
select 'VULNERABLE if cross_linked' as expect, thread_id = :'other_thread' as cross_linked from project_needs where id = :'nid';
