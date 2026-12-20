\set ON_ERROR_STOP off
\set P1 '''10000000-0000-4000-8000-000000000001'''
\set P2 '''10000000-0000-4000-8000-000000000002'''
reset role;
-- ===================== B. profiles ====================================
select tt.sec('B profiles');
set role authenticated; select tt.as_user(4);
select tt.err('own headline update', $$update users set headline='Civil engineer', bio='Bridges', location='Lisbon' where id=tt.u(4)$$, 'OK');
select tt.err('timezone valid', $$update users set timezone='Europe/Berlin' where id=tt.u(4)$$, 'OK');
select tt.err('timezone invalid', $$update users set timezone='Mars/Base' where id=tt.u(4)$$, '22023');
select tt.err('links ok', $$update users set links='[{"label":"site","url":"https://example.org"}]' where id=tt.u(4)$$, 'OK');
select tt.err('links javascript: rejected', $$update users set links='[{"label":"x","url":"javascript:alert(1)"}]' where id=tt.u(4)$$, '23514');
select tt.err('looking_for invalid value', $$update users set looking_for='{teammates,hax}' where id=tt.u(4)$$, '23514');
select tt.err('cannot set trust_level', $$update users set trust_level=3 where id=tt.u(4)$$, '42501');
select tt.err('cannot set is_moderator', $$update users set is_moderator=true where id=tt.u(4)$$, '42501');
select tt.err('cannot set is_admin', $$update users set is_admin=true where id=tt.u(4)$$, '42501');
select tt.err('cannot set post_count', $$update users set post_count=999 where id=tt.u(4)$$, '42501');
select tt.err('cannot spoof github_username', $$update users set github_username='torvalds' where id=tt.u(4)$$, '42501');
select tt.err('handle reserved', $$update users set handle='admin' where id=tt.u(4)$$, '22023');
select tt.err('handle format', $$update users set handle='Bad Handle' where id=tt.u(4)$$, '23514');
select tt.err('handle change ok', $$update users set handle='carl-eng' where id=tt.u(4)$$, 'OK');
select tt.err('handle change again within 30d blocked', $$update users set handle='carl-eng2' where id=tt.u(4)$$, '22023');
select tt.check('cannot edit another profile', tt.rows($$update users set headline='pwn' where id=tt.u(5)$$) = 0);
select tt.err('email not selectable by authenticated', $$select email from users limit 1$$, '42501');
select tt.err('select * on users now fails for authenticated (BREAKING, documented)', $$select * from users limit 1$$, '42501');
select tt.err('handle+headline selectable', $$select handle, headline, trust_level from users limit 1$$, 'OK');
reset role; set role anon; select tt.as_user(0);
select tt.err('anon cannot read email', $$select email from users$$, '42501');
select tt.check('anon reads public profile', (select count(*) from users where handle='carl-eng')=1);
select tt.err('anon cannot read private prefs col', $$select email_digest from users$$, '42501');
reset role;

-- ===================== C. skills ======================================
select tt.sec('C skills taxonomy');
select tt.check('16 disciplines seeded', (select count(*) from disciplines)=16);
select tt.check('>=80 skills seeded', (select count(*) from skills)>=80);
select tt.check('professional disciplines flagged', (select array_agg(slug order by slug) from disciplines where is_professional) = array['architecture','funding','health','legal']);
set role authenticated; select tt.as_user(6);
select tt.err('add own skill', $$insert into member_skills(user_id,skill_id,level,years,hours_per_week,open_to_mentor) select tt.u(6), id, 3, 5, 4, true from skills where slug='housing-tenancy-law'$$, 'OK');
select tt.err('cannot add skill for others', $$insert into member_skills(user_id,skill_id) select tt.u(5), id from skills where slug='frontend'$$, '42501');
select tt.err('level out of range', $$insert into member_skills(user_id,skill_id,level) select tt.u(6), id, 9 from skills where slug='frontend'$$, '23514');
select tt.err('level 4 expert', $$update member_skills set level=4 where user_id=tt.u(6)$$, 'OK');
select tt.err('fill to 25 skills', $$insert into member_skills(user_id,skill_id) select tt.u(6), id from skills where slug <> 'housing-tenancy-law' order by id limit 24$$, 'OK');
select tt.err('26th skill rejected', $$insert into member_skills(user_id,skill_id) select tt.u(6), id from skills where id not in (select skill_id from member_skills where user_id=tt.u(6)) limit 1$$, '22023');
select tt.err('non-admin cannot create skill', $$insert into skills(discipline_id,slug,label) values (1,'x-skill','X Skill')$$, '42501');
select tt.err('non-admin cannot edit disciplines', $$update disciplines set label='hax'$$, 'OK');
select tt.check('...and it affected 0 rows', (select label from disciplines where slug='legal')='Law & policy');
reset role;
delete from member_skills where user_id = tt.u(6) and skill_id <> (select id from skills where slug='housing-tenancy-law');
select tt.check('skill_labels denormalised', (select skill_labels from users where id=tt.u(6)) = 'Housing & tenancy law');
select tt.check('skills.member_count trigger', (select member_count from skills where slug='housing-tenancy-law')=1);
-- skills for later matching
insert into member_skills(user_id, skill_id, level, hours_per_week) select tt.u(4), id, 4, 10 from skills where slug='ux-design';
insert into member_skills(user_id, skill_id, level) select tt.u(4), id, 3 from skills where slug='user-research';
insert into member_skills(user_id, skill_id, level) select tt.u(5), id, 3 from skills where slug='frontend';
insert into member_skills(user_id, skill_id, level) select tt.u(5), id, 2 from skills where slug='ux-design';
insert into member_skills(user_id, skill_id, level) select tt.u(3), id, 4 from skills where slug='gis';
update users set availability='open', availability_hours_week=10 where id=tt.u(4);
update users set availability='limited', availability_hours_week=4, headline='Frontend dev' where id=tt.u(5);
update users set availability='open' where id=tt.u(6);
update users set availability='open' where id in (tt.u(3));
truncate rate_limits;
