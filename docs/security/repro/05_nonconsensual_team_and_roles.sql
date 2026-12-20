-- SEC-05: any project creator can (a) add ANY user to their team with attacker-controlled role label text (also delivered as a
-- notification to the victim), and (b) grant 'maintainer' to ANY user through direct project_roles INSERT. No consent step.
\ir _lib.sql
select pg_temp.mkuser(9040, 0), pg_temp.mkuser(9041, 1);   -- attacker, victim
set role authenticated; select pg_temp.as_(9040);
select create_project('Roles repro project','summary for repro','body','roles-repro','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
select add_team_member(:'pid', pg_temp.uid(9041), 'Funder & maintainer of <anything the attacker types>', null);
insert into project_roles(project_id,user_id,granted_by,role) values (:'pid', pg_temp.uid(9041), pg_temp.uid(9040), 'maintainer');
reset role;
select 'VULNERABLE if victim listed' as expect, user_id, role_label from team_members where project_id=:'pid' and user_id=pg_temp.uid(9041);
select 'VULNERABLE if role row exists' as expect, user_id, role from project_roles where project_id=:'pid' and user_id=pg_temp.uid(9041);
select 'victim notification payload' as note, type, data from notifications where user_id=pg_temp.uid(9041) order by id desc limit 1;
