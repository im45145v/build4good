\set ON_ERROR_STOP off
reset role;
select tt.sec('AI 0011');
truncate rate_limits;
-- ---- opt-in toggle (column grants + guard trigger)
set role authenticated; select tt.as_user(2);
select tt.err('maintainer flips ai_enabled', $$update projects set ai_enabled = true where id = '10000000-0000-4000-8000-000000000001'$$, 'OK');
reset role;
select tt.check('ai_enabled now true', (select ai_enabled from projects where id='10000000-0000-4000-8000-000000000001'));
set role authenticated; select tt.as_user(3);
select tt.err('fact editor cannot flip ai_enabled (guard)', $$update projects set ai_enabled = false where id = '10000000-0000-4000-8000-000000000001'$$, '42501');
select tt.as_user(5);
select tt.check('stranger update ai_enabled touches 0 rows', tt.rows($$update projects set ai_enabled = false where id = '10000000-0000-4000-8000-000000000001'$$) = 0);
set role anon; select tt.as_user(0);
select tt.check('anon can read ai_enabled', (select ai_enabled from projects where id='10000000-0000-4000-8000-000000000001'));
-- ---- begin_run gates
set role authenticated; select tt.as_user(5);
select tt.err('member requests a single lens', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','lens',array['idea_sharpener'])$$, 'OK');
reset role;
select tt.check('lens run row queued by u5', (select count(*) from ai_runs where triggered_by=tt.u(5) and status='queued')=1);
set role authenticated; select tt.as_user(5);
select tt.err('second run while one is queued -> AI004', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','lens',array['feasibility'])$$, 'AI004');
select tt.err('member cannot incubate', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','incubation',array['feasibility'])$$, '42501');
reset role; update ai_runs set status='succeeded', finished_at=now();
set role authenticated; select tt.as_user(2);
select tt.err('manager incubates', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','incubation',array['idea_sharpener','feasibility','devils_advocate'])$$, 'OK');
reset role;
select tt.check('incubation = 1 parent + 3 children', (select count(*) from ai_runs where kind='incubation')=1 and (select count(*) from ai_runs where parent_run_id is not null)=3);
update ai_runs set status='succeeded', finished_at=now();
set role authenticated; select tt.as_user(2);
select tt.err('invalid kind', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','bogus',array['x'])$$, '22023');
select tt.err('too many lenses', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','lens',array['a','b'])$$, '22023');
reset role;
-- project not opted in
update projects set ai_enabled=false where id='10000000-0000-4000-8000-000000000003';
set role authenticated; select tt.as_user(1);
select tt.err('ai not enabled on idea -> AI002', $$select ai_begin_run('10000000-0000-4000-8000-000000000003','lens',array['idea_sharpener'])$$, 'AI002');
select tt.err('admin on hidden non-opted project -> AI002', $$select ai_begin_run('10000000-0000-4000-8000-000000000027','lens',array['idea_sharpener'])$$, 'AI002');
reset role;
select tt.check('anon cannot execute ai_begin_run', not has_function_privilege('anon','public.ai_begin_run(uuid,text,text[],text)','execute'));
-- kill switch
update ai_settings set enabled=false;
update ai_runs set status='succeeded', finished_at=now();
set role authenticated; select tt.as_user(2);
select tt.err('kill switch -> AI001', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','lens',array['summarizer'])$$, 'AI001');
select tt.check('run gate says paused', ai_run_gate('10000000-0000-4000-8000-000000000001')='paused');
reset role; update ai_settings set enabled=true;
-- budget
update ai_runs set neurons_est = 9000 where id=(select id from ai_runs order by created_at limit 1);
set role authenticated; select tt.as_user(2);
select tt.err('daily budget used -> AI003', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','lens',array['summarizer'])$$, 'AI003');
reset role; update ai_runs set neurons_est = null;
-- per-user cap
truncate rate_limits; update ai_runs set created_at = now() - interval '2 days';
update ai_settings set per_user_daily_runs = 2;
set role authenticated; select tt.as_user(2);
select tt.err('user run 1', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','lens',array['summarizer'])$$, 'OK');
reset role; update ai_runs set status='succeeded', finished_at=now();
set role authenticated; select tt.as_user(2);
select tt.err('user run 2', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','lens',array['summarizer'])$$, 'OK');
reset role; update ai_runs set status='succeeded', finished_at=now();
set role authenticated; select tt.as_user(2);
select tt.err('user run 3 -> RL001', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','lens',array['summarizer'])$$, 'RL001');
reset role; update ai_settings set per_user_daily_runs = 10; update ai_runs set created_at = now() - interval '2 days'; truncate rate_limits;
-- per-project cap
update ai_settings set per_project_daily_runs = 1;
set role authenticated; select tt.as_user(2);
select tt.err('project run 1', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','lens',array['summarizer'])$$, 'OK');
reset role; update ai_runs set status='succeeded', finished_at=now();
set role authenticated; select tt.as_user(5);
select tt.err('project cap -> RL001', $$select ai_begin_run('10000000-0000-4000-8000-000000000001','lens',array['summarizer'])$$, 'RL001');
select tt.check('gate: project_limit', ai_run_gate('10000000-0000-4000-8000-000000000001')='project_limit');
reset role; update ai_settings set per_project_daily_runs = 6; update ai_runs set created_at = now() - interval '2 days'; truncate rate_limits;

-- ---- RLS on tables
insert into ai_runs(id, project_id, triggered_by, kind, lens, status) values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', tt.u(5), 'lens', 'architect', 'succeeded');
insert into ai_outputs(id, run_id, project_id, lens, content) values ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001','architect','{"summary":"x"}');
insert into ai_outputs(id, run_id, project_id, lens, content, hidden_at, hidden_reason) values ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001','legal_scout','{"summary":"y"}', now(), 'guard');
insert into ai_proposals(id, project_id, output_id, lens, kind, title, detail, dedupe_key) values
 ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','architect','need','Find a tenancy lawyer','Needs review','need-lawyer'),
 ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','feasibility','milestone','Paper prototype','Two weeks','ms-proto'),
 ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','idea_sharpener','question','Who is the user?','Name three groups','q-user'),
 ('40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','devils_advocate','risk','Single maintainer','Bus factor','r-bus'),
 ('40000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','funding_scout','need','Unwanted','x','need-unwanted');
set role anon; select tt.as_user(0);
select tt.check('anon sees visible output, not hidden one', (select count(*) from ai_outputs where project_id='10000000-0000-4000-8000-000000000001')=1);
select tt.check('anon sees proposals', (select count(*) from ai_proposals where project_id='10000000-0000-4000-8000-000000000001')=5);
select tt.err('anon cannot read ai_runs', $$select count(*) from ai_runs$$, '42501');
select tt.err('anon cannot insert outputs', $$insert into ai_outputs(run_id,project_id,lens,content) values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001','x','{}')$$, '42501');
set role authenticated; select tt.as_user(5);
select tt.check('member sees own run', (select count(*) from ai_runs where id='20000000-0000-4000-8000-000000000001')=1);
select tt.as_user(4);
select tt.check('other member does not see run', (select count(*) from ai_runs where id='20000000-0000-4000-8000-000000000001')=0);
select tt.err('client cannot insert proposals', $$insert into ai_proposals(project_id,kind,title,dedupe_key) values ('10000000-0000-4000-8000-000000000001','need','Forged proposal','k1')$$, '42501');
select tt.err('client cannot update proposal state', $$update ai_proposals set state='accepted' where id='40000000-0000-4000-8000-000000000001'$$, '42501');
select tt.err('client cannot insert runs', $$insert into ai_runs(project_id,kind) values ('10000000-0000-4000-8000-000000000001','lens')$$, '42501');
select tt.err('client cannot read ai_settings secrets? (can read caps)', $$select enabled from ai_settings$$, 'OK');
select tt.err('non-admin cannot update ai_settings', $$update ai_settings set enabled=false$$, 'OK');
reset role; select tt.check('...and it changed nothing', (select enabled from ai_settings));
set role authenticated; select tt.as_user(1);
select tt.err('admin updates ai_settings', $$update ai_settings set daily_neuron_budget = 7000$$, 'OK');
reset role; select tt.check('admin change applied', (select daily_neuron_budget from ai_settings)=7000);
update ai_settings set daily_neuron_budget=8000;
set role authenticated; select tt.as_user(2);
select tt.check('manager sees hidden output', (select count(*) from ai_outputs where project_id='10000000-0000-4000-8000-000000000001')=2);
reset role;
update projects set ai_enabled=false where id='10000000-0000-4000-8000-000000000001';
set role anon; select tt.as_user(0);
select tt.check('opt-out hides AI content from the public', (select count(*) from ai_outputs where project_id='10000000-0000-4000-8000-000000000001')=0 and (select count(*) from ai_proposals where project_id='10000000-0000-4000-8000-000000000001')=0);
reset role; update projects set ai_enabled=true where id='10000000-0000-4000-8000-000000000001';

-- ---- feedback
set role authenticated; select tt.as_user(4);
select tt.err('rate visible output +1', $$select ai_rate_output('30000000-0000-4000-8000-000000000001', 1::smallint)$$, 'OK');
select tt.err('rate again -1 (upsert)', $$select ai_rate_output('30000000-0000-4000-8000-000000000001', -1::smallint)$$, 'OK');
select tt.check('single feedback row with -1', (select count(*)=1 and min(rating)=-1 from ai_feedback where user_id=tt.u(4)));
select tt.err('rate hidden output -> NF001', $$select ai_rate_output('30000000-0000-4000-8000-000000000002', 1::smallint)$$, 'NF001');
select tt.err('bad rating', $$select ai_rate_output('30000000-0000-4000-8000-000000000001', 5::smallint)$$, '22023');
select tt.as_user(5);
select tt.check('feedback is private to author', (select count(*) from ai_feedback)=0);
set role anon; select tt.as_user(0);
select tt.err('anon cannot rate', $$select ai_rate_output('30000000-0000-4000-8000-000000000001', 1::smallint)$$, '42501');

-- ---- accept / reject
reset role;
set role authenticated; select tt.as_user(5);
select tt.err('member cannot accept', $$select ai_accept_proposal('40000000-0000-4000-8000-000000000001')$$, '42501');
select tt.err('member cannot reject', $$select ai_reject_proposal('40000000-0000-4000-8000-000000000001')$$, '42501');
select tt.as_user(2);
select tt.err('manager accepts need', $$select ai_accept_proposal('40000000-0000-4000-8000-000000000001')$$, 'OK');
select tt.err('manager accepts milestone with edit', $$select ai_accept_proposal('40000000-0000-4000-8000-000000000002', 'Paper prototype (edited)', 'One week')$$, 'OK');
select tt.err('manager accepts question', $$select ai_accept_proposal('40000000-0000-4000-8000-000000000003')$$, 'OK');
select tt.err('manager accepts risk', $$select ai_accept_proposal('40000000-0000-4000-8000-000000000004')$$, 'OK');
reset role;
select tt.check('need row created by accepter', (select count(*)=1 from project_needs n join ai_proposals p on p.created_ref_id=n.id where p.id='40000000-0000-4000-8000-000000000001' and n.created_by=tt.u(2) and n.project_id='10000000-0000-4000-8000-000000000001' and n.status='open'));
select tt.check('need uses mapped discipline (architecture)', (select d.slug from project_needs n join disciplines d on d.id=n.discipline_id join ai_proposals p on p.created_ref_id=n.id where p.id='40000000-0000-4000-8000-000000000001')='architecture');
select tt.check('milestone created with edited title', (select count(*)=1 from milestones m join ai_proposals p on p.created_ref_id=m.id where p.id='40000000-0000-4000-8000-000000000002' and m.title='Paper prototype (edited)' and m.created_by=tt.u(2)));
select tt.check('question thread created, type question, author accepter', (select t.type='question' and t.author_id=tt.u(2) from threads t join ai_proposals p on p.created_ref_id=t.id where p.id='40000000-0000-4000-8000-000000000003'));
select tt.check('thread OP post carries AI footer', (select po.body like '%AI-generated%' from posts po join ai_proposals p on p.created_ref_id=po.thread_id where p.id='40000000-0000-4000-8000-000000000003' and po.is_op));
select tt.check('risk becomes discussion thread titled Risk:', (select t.type='discussion' and t.title like 'Risk: %' from threads t join ai_proposals p on p.created_ref_id=t.id where p.id='40000000-0000-4000-8000-000000000004'));
select tt.check('proposals marked accepted w/ decider', (select count(*)=4 from ai_proposals where state='accepted' and decided_by=tt.u(2)));
select tt.check('activity logged', (select count(*)=4 from activity_log where action='ai_proposal_accepted' and project_id='10000000-0000-4000-8000-000000000001'));
set role authenticated; select tt.as_user(2);
select tt.check('accept is idempotent (same ref, already=true)', (select (ai_accept_proposal('40000000-0000-4000-8000-000000000001')->>'already')::boolean));
reset role; select tt.check('...and created no duplicate need', (select count(*)=1 from project_needs where title like 'Find a tenancy lawyer%' and project_id='10000000-0000-4000-8000-000000000001'));
set role authenticated; select tt.as_user(2);
select tt.err('manager rejects', $$select ai_reject_proposal('40000000-0000-4000-8000-000000000005', 'not now')$$, 'OK');
select tt.err('cannot accept a rejected proposal', $$select ai_accept_proposal('40000000-0000-4000-8000-000000000005')$$, '22023');
select tt.err('cannot reject an accepted proposal', $$select ai_reject_proposal('40000000-0000-4000-8000-000000000001')$$, '22023');
select tt.err('unknown proposal NF001', $$select ai_accept_proposal(gen_random_uuid())$$, 'NF001');
reset role;
select tt.check('rejected has note', (select state='rejected' and decision_note='not now' from ai_proposals where id='40000000-0000-4000-8000-000000000005'));
-- dedupe uniqueness
select tt.err('unique (project, dedupe_key)', $$insert into ai_proposals(project_id,kind,title,dedupe_key) values ('10000000-0000-4000-8000-000000000001','need','Dup','need-lawyer')$$, '23505');

-- ---- delete output
set role authenticated; select tt.as_user(5);
select tt.err('member cannot delete output', $$select ai_delete_output('30000000-0000-4000-8000-000000000001')$$, '42501');
select tt.as_user(2);
select tt.err('manager deletes output', $$select ai_delete_output('30000000-0000-4000-8000-000000000001')$$, 'OK');
reset role;
select tt.check('output gone, proposals kept (output_id null)', (select count(*)=0 from ai_outputs where id='30000000-0000-4000-8000-000000000001') and (select count(*)=5 from ai_proposals where project_id='10000000-0000-4000-8000-000000000001'));

-- ---- flags / moderation for ai_output
set role authenticated; select tt.as_user(4);
select tt.err('report an AI output', $$insert into flags(item_type,item_id,user_id,reason,category) values ('ai_output','30000000-0000-4000-8000-000000000002', tt.u(4),'wrong','unsafe_advice')$$, 'OK');
select tt.err('report missing AI output -> NF001', $$insert into flags(item_type,item_id,user_id,reason) values ('ai_output',gen_random_uuid(), tt.u(4),'x')$$, 'NF001');
select tt.as_user(3);
select tt.err('moderator unhides AI output', $$select moderate_item('ai_output','30000000-0000-4000-8000-000000000002', false)$$, 'OK');
reset role; select tt.check('output visible again', (select hidden_at is null from ai_outputs where id='30000000-0000-4000-8000-000000000002'));
set role authenticated; select tt.as_user(2);
select tt.err('manager hides AI output', $$select moderate_item('ai_output','30000000-0000-4000-8000-000000000002', true, 'noisy')$$, 'OK');
select tt.err('manager can restore own hide', $$select moderate_item('ai_output','30000000-0000-4000-8000-000000000002', false)$$, 'OK');
select tt.as_user(5);
select tt.err('stranger cannot moderate ai output', $$select moderate_item('ai_output','30000000-0000-4000-8000-000000000002', true)$$, '42501');
reset role;
select tt.check('existing item types still flaggable (project)', (select count(*)=1 from (select 1 from pg_constraint where conname='flags_item_type_check' and pg_get_constraintdef(oid) like '%ai_output%' and pg_get_constraintdef(oid) like '%post%') x));
-- cascade
delete from projects where id='10000000-0000-4000-8000-000000000012';
select tt.check('every ai table has RLS', (select count(*)=5 from pg_tables where schemaname='public' and tablename in ('ai_settings','ai_runs','ai_outputs','ai_proposals','ai_feedback') and rowsecurity));
