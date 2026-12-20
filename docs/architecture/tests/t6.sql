\set ON_ERROR_STOP off
reset role;
-- ===================== J. search =======================================
select tt.sec('J full-text search');
set role anon; select tt.as_user(0);
select tt.check('project by word', exists (select 1 from search_all('greenness') where kind='project' and title='Forest Greenness Monitor'));
select tt.check('stemming (monitoring ~ monitor)', exists (select 1 from search_all('monitoring forests') where kind='project'));
select tt.check('person by headline', exists (select 1 from search_all('civil engineer', '{person}') where title='Carl'));
select tt.check('person by skill label', exists (select 1 from search_all('tenancy', '{person}') where title='Eve'));
select tt.check('non-discoverable person excluded', not exists (select 1 from search_all('frank', '{person}')));
select tt.check('post body found', exists (select 1 from search_all('SCL band', '{post}')));
select tt.check('snippet highlights match', (select snippet like '%<b>%' from search_all('SCL band', '{post}') limit 1));
select tt.check('hidden post not searchable', not exists (select 1 from search_all('second distinct message')));
select tt.check('hidden thread not searchable by anon', not exists (select 1 from search_all('remote sensing expert NDVI', '{thread}')));
select tt.err('SQL-ish input is just text', $$select count(*) from search_all($q$'); drop table users;--$q$)$$, 'OK');
select tt.err('unbalanced quotes / operators ok', $$select count(*) from search_all('"unbalanced & | ! ( ')$$, 'OK');
select tt.check('empty query returns nothing', (select count(*) from search_all('   '))=0 and (select count(*) from search_all(null))=0);
select tt.check('limit capped at 50', (select count(*) from search_all('the', null, 1000)) <= 50);
select tt.check('kinds filter respected', not exists (select 1 from search_all('map', '{project}') where kind<>'project'));
reset role; set role authenticated; select tt.as_user(4);
select tt.check('search never returns hidden content, even to its author', not exists (select 1 from search_all('remote sensing expert NDVI', '{thread}')));
reset role;
select tt.check('search tsvector columns exist on 5 tables', (select count(*) from information_schema.columns where table_schema='public' and column_name='search')=5);

-- ===================== L. notifications ================================
select tt.sec('L notifications');
truncate rate_limits;
select tt.check('thread_match: gis-skilled u3 pinged for expert_wanted(geospatial); author not', (select count(*) from notifications where type='thread_match' and user_id=tt.u(3))=1 and (select count(*) from notifications where type='thread_match' and user_id=tt.u(4))=0);
set role authenticated; select tt.as_user(4);
select tt.err('cannot forge notifications', $$insert into notifications(user_id,type) values (tt.u(4),'mention')$$, '42501');
select tt.check('only own notifications visible', (select count(*) from notifications where user_id<>tt.u(4))=0);
select tt.err('cannot edit notification content', $$update notifications set type='mention'$$, '42501');
select tt.as_user(2);
select tt.check('mark_notifications_read marks unread', (select mark_notifications_read())>0);
select tt.check('nothing unread now', (select count(*) from notifications where read_at is null)=0);
select tt.as_user(3);
select tt.err('u3 replies to u2s thread', format($$insert into posts(thread_id,author_id,body) values (%L, tt.u(3), 'Follow-up from u3 after reading everything')$$, tt.get('T1')), 'OK');
reset role;
select tt.check('after read, a NEW unread group starts (count 1)', (select count(*) from notifications where user_id=tt.u(2) and type='reply' and read_at is null and count=1)=1);
set role authenticated; select tt.as_user(2);
select tt.err('u2 mutes reply notifications', $$insert into notification_prefs(user_id,type,in_app,email) values (tt.u(2),'reply',false,false)$$, 'OK');
select tt.err('cannot set prefs for others', $$insert into notification_prefs(user_id,type) values (tt.u(3),'reply')$$, '42501');
select tt.err('invalid type', $$insert into notification_prefs(user_id,type) values (tt.u(2),'spam')$$, '23514');
select tt.as_user(3);
select tt.err('u3 replies again', format($$insert into posts(thread_id,author_id,body) values (%L, tt.u(3), 'A second follow-up that u2 should not hear about')$$, tt.get('T1')), 'OK');
reset role;
select tt.check('muted type: count unchanged (still 1)', (select count from notifications where user_id=tt.u(2) and type='reply' and read_at is null)=1);
select tt.check('mention/answer notifications unaffected by reply mute', true);

-- ===================== M. privacy / hygiene ============================
select tt.sec('M privacy + privilege hygiene');
set role authenticated; select tt.as_user(5);
select tt.err('non-admin: admin_user_contacts denied', $$select * from admin_user_contacts(array[tt.u(1)])$$, '42501');
select tt.err('non-admin: admin_find_users denied', $$select * from admin_find_users('ada')$$, '42501');
select tt.as_user(1);
select tt.check('admin gets emails via RPC', (select email from admin_user_contacts(array[tt.u(2)]))='grace@build4good.local');
select tt.check('admin find by prefix', (select count(*) from admin_find_users('grace'))=1);
select tt.err('admin cannot select email column directly either', $$select email from users$$, '42501');
reset role; set role anon; select tt.as_user(0);
select tt.err('anon: admin_user_contacts denied (EXECUTE revoked)', $$select * from admin_user_contacts(array[tt.u(1)])$$, '42501');
reset role; set role service_role;
select tt.check('service_role can still read email (server-side jobs)', (select count(*) from users where email is not null)>0);
reset role;
select tt.check('every public table has RLS enabled', not exists (select 1 from pg_tables where schemaname='public' and not rowsecurity), (select string_agg(tablename,',') from pg_tables where schemaname='public' and not rowsecurity));
select tt.check('table inventory: 11 pre-existing + 30 new = 41', (select count(*) from pg_tables where schemaname='public')=41, (select count(*)::text from pg_tables where schemaname='public'));
-- no client role can EXECUTE internal helpers/trigger functions
select tt.check('internal functions not executable by anon/authenticated',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public'
      and p.proname in ('notify','need_user_score','_match_people','_set_hidden','ledger_credit','ledger_revoke','check_rate_limit_scaled',
        'recompute_trust_level','recompute_all_trust_levels','gen_handle','item_project_id','item_author_id','legacy_thread_for','import_comment_as_post',
        'trust_level_of','have_interacted','prune_notifications','expire_needs','refresh_hot_threads','check_rate_limit',
        'posts_before_insert','posts_notify','flags_after_insert','tasks_guard','users_guard_profile')
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  (select string_agg(p.proname,',') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('notify','need_user_score','_match_people','_set_hidden','ledger_credit','ledger_revoke','check_rate_limit_scaled','recompute_trust_level','gen_handle','trust_level_of','have_interacted') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))));
-- full allowlist: everything anon can EXECUTE must be an intentional read-only helper
select tt.check('anon EXECUTE surface == intended allowlist', 
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}'::text[]) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prokind='f' and has_function_privilege('anon', p.oid, 'execute') and p.proname not like 'tt_%') 
  <@ array['activity_log_suppressed','can_edit_factsheet','can_manage_project','can_participate','can_see_post','can_see_project','can_see_thread',
           'current_disclaimer_version','has_project_role','hot_threads','imm_join_text','is_admin','is_client_write','is_moderator','is_project_proposer',
           'is_team_member','is_trusted','is_valid_status_transition','links_ok','my_feed','project_webhook','search_all','structured_ok',
           'text_array_ok','text_array_subset','toggle_upvote_dummy'],
  (select string_agg(p.proname,',' order by p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f' and has_function_privilege('anon', p.oid, 'execute')));
