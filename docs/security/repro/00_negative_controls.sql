-- Negative controls: every statement below is EXPECTED TO FAIL (permission denied / RLS / not allowed). A row printed as
-- "ALLOWED" is a regression. Run as an ordinary authenticated user (trust 0) and as anon.
\ir _lib.sql
select pg_temp.mkuser(9900, 0);
create or replace function pg_temp.try(label text, q text) returns void language plpgsql as $$
declare st text := 'ALLOWED'; n bigint := 0;
begin
  begin execute q; get diagnostics n = row_count; exception when others then st := 'denied('||sqlstate||')'; end;
  if st = 'ALLOWED' and n = 0 then st := 'ok: 0 rows (RLS filtered)'; elsif st = 'ALLOWED' then st := 'ALLOWED ('||n||' rows) <-- REGRESSION'; end if;
  raise notice '% -> %', rpad(label, 60), st;
end $$;
set role authenticated; select pg_temp.as_(9900);
select pg_temp.try('refresh_hot_threads', 'select refresh_hot_threads()');
select pg_temp.try('recompute_all_trust_levels', 'select recompute_all_trust_levels()');
select pg_temp.try('expire_needs', 'select expire_needs()');
select pg_temp.try('prune_notifications', 'select prune_notifications()');
select pg_temp.try('project_webhook_internal', 'select project_webhook_internal((select id from projects limit 1))');
select pg_temp.try('notify() forge notification', $q$select notify(pg_temp.uid(1),'mention',null)$q$);
select pg_temp.try('_set_hidden', $q$select _set_hidden('post',(select id from posts limit 1),true,'x',null)$q$);
select pg_temp.try('ledger_credit', $q$select ledger_credit((select id from projects limit 1), pg_temp.uid(9900), 'manual', gen_random_uuid(), null, 10::smallint, 'x')$q$);
select pg_temp.try('recompute_trust_level', $q$select recompute_trust_level(pg_temp.uid(9900))$q$);
select pg_temp.try('sanction_user (non-mod)', $q$select sanction_user(pg_temp.uid(3),'mute',1,'x')$q$);
select pg_temp.try('admin_user_contacts (non-admin)', $q$select * from admin_user_contacts(array[pg_temp.uid(1)])$q$);
select pg_temp.try('admin_find_users (non-admin)', $q$select * from admin_find_users('ada',5)$q$);
select pg_temp.try('admin_set_user_standing (non-admin)', $q$select admin_set_user_standing(pg_temp.uid(9900), true, 3::smallint)$q$);
select pg_temp.try('verify_attestation (non-admin)', $q$select verify_attestation(gen_random_uuid(), true, null)$q$);
select pg_temp.try('moderate_item project (non-admin)', $q$select moderate_item('project',(select id from projects limit 1), true, 'x')$q$);
select pg_temp.try('resolve_flag (non-mod)', $q$select resolve_flag(gen_random_uuid(),'dismissed')$q$);
select pg_temp.try('UPDATE users.is_admin', $q$update users set is_admin = true where id = pg_temp.uid(9900)$q$);
select pg_temp.try('UPDATE users.is_moderator', $q$update users set is_moderator = true where id = pg_temp.uid(9900)$q$);
select pg_temp.try('UPDATE users.trust_level', $q$update users set trust_level = 3 where id = pg_temp.uid(9900)$q$);
select pg_temp.try('UPDATE users.email (column)', $q$update users set email = 'x@y.z' where id = pg_temp.uid(9900)$q$);
select pg_temp.try('SELECT users.email', $q$select email from users limit 1$q$);
select pg_temp.try('INSERT notifications', $q$insert into notifications(user_id,type) values (pg_temp.uid(1),'mention')$q$);
select pg_temp.try('INSERT contributions', $q$insert into contributions(project_id,user_id,kind,source_id,weight) values ((select id from projects limit 1), pg_temp.uid(9900),'manual',gen_random_uuid(),10)$q$);
select pg_temp.try('INSERT team_members', $q$insert into team_members(project_id,user_id,role_label) values ((select id from projects limit 1), pg_temp.uid(9900),'x')$q$);
select pg_temp.try('INSERT mentions', $q$insert into mentions(post_id,mentioned_user_id) values ((select id from posts limit 1), pg_temp.uid(1))$q$);
select pg_temp.try('INSERT activity_log', $q$insert into activity_log(project_id,actor_id,action) values ((select id from projects limit 1), pg_temp.uid(9900),'x')$q$);
select pg_temp.try('INSERT project_roles on foreign project (self-grant)', $q$insert into project_roles(project_id,user_id,granted_by,role) values ((select id from projects where proposer_id<>pg_temp.uid(9900) limit 1), pg_temp.uid(9900), pg_temp.uid(9900),'maintainer')$q$);
select pg_temp.try('INSERT offers for another user', $q$insert into offers(need_id,user_id,message) values ((select id from project_needs where status='open' limit 1), pg_temp.uid(2),'x')$q$);
select pg_temp.try('INSERT endorsements w/o interaction', $q$insert into endorsements(endorser_id,endorsee_id,discipline_id) values (pg_temp.uid(9900), pg_temp.uid(2),(select id from disciplines limit 1))$q$);
select pg_temp.try('INSERT posts as another author', $q$insert into posts(thread_id,author_id,body) values ((select id from threads where not is_legacy limit 1), pg_temp.uid(2),'forged')$q$);
select pg_temp.try('UPDATE ai_settings (kill switch)', $q$update ai_settings set enabled = false$q$);
select pg_temp.try('SELECT rate_limits', $q$select * from rate_limits$q$);
select pg_temp.try('SELECT attestation_private (count only)', $q$select count(*) from attestation_private having count(*) > 0$q$);
select pg_temp.try('SELECT moderation_log rows', $q$select 1 from moderation_log limit 1$q$);
reset role;
set role anon; select pg_temp.as_(0);
select pg_temp.try('anon: read notifications', 'select * from notifications');
select pg_temp.try('anon: read flags (rows)', 'select 1 from flags limit 1');
select pg_temp.try('anon: read user_sanctions (rows)', 'select 1 from user_sanctions limit 1');
select pg_temp.try('anon: toggle_upvote', $q$select * from toggle_upvote((select id from projects limit 1))$q$);
select pg_temp.try('anon: add_team_member', $q$select add_team_member((select id from projects limit 1), pg_temp.uid(2),'x',null)$q$);
reset role;
-- row-count based controls (RLS filters instead of raising)
set role authenticated; select pg_temp.as_(9900);
select 'flags visible to a non-reporter (expect 0)' as note, count(*) from flags;
select 'sanctions visible to a non-subject (expect 0)' as note, count(*) from user_sanctions;
select 'foreign notifications visible (expect 0)' as note, count(*) from notifications;
select 'foreign ai_runs visible (expect 0)' as note, count(*) from ai_runs;
select 'foreign offers visible (expect 0)' as note, count(*) from offers;
reset role;
