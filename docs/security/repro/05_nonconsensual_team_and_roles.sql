-- SEC-05: team membership and maintainer role used to be forced on any user with attacker-controlled role text.
-- FIXED in 0015: add_team_member / invite_to_project create a pending invitation; only the invitee can accept; direct
-- project_roles inserts for other users are denied; the notification carries no free text.
\ir _lib.sql
select pg_temp.mkuser(9040, 0), pg_temp.mkuser(9041, 1);   -- attacker, victim
set role authenticated; select pg_temp.as_(9040);
select create_project('Roles repro project','summary for repro','body','roles-repro','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
select add_team_member(:'pid', pg_temp.uid(9041), 'Funder & maintainer of <anything the attacker types>', null);
select 'direct role insert' as note, pg_temp.errcode($q$insert into project_roles(project_id,user_id,granted_by,role) values ('$q$ || :'pid' || $q$', pg_temp.uid(9041), pg_temp.uid(9040), 'maintainer')$q$) as result;
reset role;
select pg_temp.verdict('SEC-05a',
  not exists (select 1 from team_members where project_id=:'pid' and user_id=pg_temp.uid(9041))
  and not exists (select 1 from project_roles where project_id=:'pid' and user_id=pg_temp.uid(9041))
  and not exists (select 1 from notifications where user_id=pg_temp.uid(9041) and data ? 'role_label'),
  'victim is not added; no role row; notification has no attacker text');
-- victim can accept; a third party cannot
select id as inv from project_invitations where project_id=:'pid' and user_id=pg_temp.uid(9041) \gset
select pg_temp.mkuser(9042, 0);
set role authenticated; select pg_temp.as_(9042);
select 'stranger accepts victim invitation' as note, pg_temp.errcode($q$select respond_to_project_invitation('$q$ || :'inv' || $q$', true)$q$) as result;
select pg_temp.as_(9041);
select respond_to_project_invitation(:'inv', true);
reset role;
select pg_temp.verdict('SEC-05b-control',
  exists (select 1 from team_members where project_id=:'pid' and user_id=pg_temp.uid(9041) and left_at is null),
  'invitee can still join by accepting (feature intact)');
