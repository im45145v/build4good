-- SEC-15: project_needs.thread_id was client-writable with no same-project check. FIXED in 0015.
\ir _lib.sql
select pg_temp.mkuser(9100, 0);
select id as other_thread, project_id as other_project from threads where hidden_at is null and not is_legacy limit 1 \gset
set role authenticated; select pg_temp.as_(9100);
select create_project('Need link repro','summary for repro','body','need-link-repro','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
select create_need(:'pid','Need link one','description','design') as nid \gset
select pg_temp.errcode($q$update project_needs set thread_id = '$q$ || :'other_thread' || $q$' where id = '$q$ || :'nid' || $q$'$q$) as result \gset
reset role;
select pg_temp.verdict('SEC-15', :'result' like '22023%' and (select thread_id is null from project_needs where id = :'nid'), 'cross-project thread link rejected');
