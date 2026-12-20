\set ON_ERROR_STOP on
select tt.sec('setup');
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
  phone_change, phone_change_token, reauthentication_token, raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at)
select tt.u(n), '00000000-0000-0000-0000-000000000000','authenticated','authenticated', nm||'@build4good.local','',now(),'','','','','','','','',
  '{"provider":"email"}', jsonb_build_object('name', initcap(nm)), false, now(), now()
from (values (4,'carl'),(5,'dana'),(6,'eve'),(7,'frank'),(8,'gina')) v(n,nm) on conflict do nothing;
update users set created_at = now() - interval '40 days';
-- realistic standing: the trust ladder (recompute_trust_level) runs when counters change, so
-- seed users with the evidence that justifies their level instead of forcing the column
update users set created_at = now() - interval '2 hours' where id in (tt.u(4), tt.u(6));
update users set headline = 'Contributor' where id in (tt.u(2), tt.u(5), tt.u(7), tt.u(8));
insert into member_skills(user_id, skill_id, level) select u, (select id from skills where slug='project-management'), 2 from unnest(array[tt.u(2), tt.u(5), tt.u(7), tt.u(8)]) u;
update users set post_count = 10, helpful_received_count = 5 where id in (tt.u(1), tt.u(3));
update users set is_moderator = true where id = tt.u(3);
update users set is_discoverable = false where id = tt.u(7);
truncate rate_limits;
select tt.check('trust ladder: u1,u3 =2; u2,u5,u7,u8 =1; u4,u6 =0', (select array_agg(trust_level order by id) from users where id in (tt.u(1),tt.u(2),tt.u(3),tt.u(4),tt.u(5),tt.u(6),tt.u(7),tt.u(8))) = array[2,1,2,0,1,0,1,1]::smallint[], (select array_agg(trust_level order by id)::text from users));
select tt.check('5 new users got unique handles', (select count(distinct handle) from users)=8, (select string_agg(handle,',') from users));
