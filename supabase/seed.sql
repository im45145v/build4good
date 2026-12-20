-- Demo seed for build4good (M2). Runs on `supabase db reset` / fresh `supabase start`.
-- Idempotent: every insert uses fixed ids / ON CONFLICT DO NOTHING.

-- ---------------------------------------------------------------------------
-- Demo users (inserting into auth.users fires public.handle_new_user)
-- ---------------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token,
  raw_app_meta_data, raw_user_meta_data,
  is_super_admin, created_at, updated_at
)
values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'ada@build4good.local', '',
   now(),
   '', '', '', '', '', '', '', '',
   '{"provider":"email","providers":["email"]}', '{"name":"Ada Lovelace"}',
   false, now(), now()),
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'grace@build4good.local', '',
   now(),
   '', '', '', '', '', '', '', '',
   '{"provider":"email","providers":["email"]}', '{"name":"Grace Hopper"}',
   false, now(), now()),
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'linus@build4good.local', '',
   now(),
   '', '', '', '', '', '', '', '',
   '{"provider":"email","providers":["email"]}', '{"name":"Linus Torvalds"}',
   false, now(), now())
on conflict (id) do nothing;

-- Trigger-written activity rows (project_created, status_changed, ...) are
-- suppressed while seeding; this file inserts its own activity_log rows.
select set_config('app.skip_activity_log', 'on', false);

-- make one demo account an admin so /admin/tags can be explored locally
update public.users set is_admin = true
  where id = '00000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- Curated tags (15)
-- ---------------------------------------------------------------------------

insert into public.tags (slug, label, is_curated)
values
  ('ml', 'Machine Learning', true),
  ('data', 'Data', true),
  ('full-stack', 'Full-stack', true),
  ('mobile', 'Mobile', true),
  ('devops', 'DevOps', true),
  ('ui-ux', 'UI/UX', true),
  ('embedded', 'Embedded', true),
  ('gis', 'GIS', true),
  ('health', 'Health', true),
  ('education', 'Education', true),
  ('environment', 'Environment', true),
  ('accessibility', 'Accessibility', true),
  ('open-data', 'Open Data', true),
  ('security', 'Security', true),
  ('community', 'Community', true)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Featured demo projects
-- ---------------------------------------------------------------------------

insert into public.projects (
  id, slug, title, summary, body, status,
  tech_stack, help_needed, existing_repo_url, proposer_id,
  featured, created_at, updated_at
)
values
  (
    '10000000-0000-4000-8000-000000000001',
    'forest-greenness-monitor',
    'Forest Greenness Monitor',
    'Satellite and ground observations stitched into an open, neighbourhood-level map of forest health.',
    'Forests are disappearing and recovering faster than most of us can see. This project turns public satellite imagery into a simple greenness index anyone can read, then layers volunteer field reports on top.

The goal is a map that a local council, a school group, or a curious resident can open and understand in seconds — and a dataset that stays open for researchers to build on.',
    'active',
    '{"Python","PostGIS","Leaflet"}',
    '{"Backend","Geospatial data","Design"}',
    null,
    '00000000-0000-4000-8000-000000000001',
    true,
    now() - interval '6 days',
    now() - interval '1 hour'
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'street-dog-feeding',
    'Street Dog Feeding',
    'Coordinate volunteers and map feeding points so no street dog goes hungry twice.',
    'A handful of people feed hundreds of street dogs every day, but nobody knows where the gaps are. This project gives feeders a shared map of feeding points, a simple rota, and a way to flag dogs that need medical help.

It should work offline-first on a cheap phone, because that is what volunteers actually carry.',
    'needs-repo',
    '{"React Native","Supabase","Maps"}',
    '{"Mobile app","Field volunteers","Translation"}',
    null,
    '00000000-0000-4000-8000-000000000002',
    true,
    now() - interval '4 days',
    now() - interval '3 hours'
  )
on conflict (id) do nothing;

insert into public.project_tags (project_id, tag_id)
select '10000000-0000-4000-8000-000000000001', t.id
  from public.tags t
  where t.slug in ('environment', 'open-data', 'gis', 'ml')
on conflict do nothing;

insert into public.project_tags (project_id, tag_id)
select '10000000-0000-4000-8000-000000000002', t.id
  from public.tags t
  where t.slug in ('community', 'mobile', 'health', 'data')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Comments (one suggestion per project) and upvotes
-- ---------------------------------------------------------------------------

insert into public.comments (id, project_id, user_id, body, is_suggestion, created_at)
values
  ('20000000-0000-4000-8000-000000000001',
   '10000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000002',
   'Public Sentinel-2 imagery is free and refreshed every few days — that could keep the whole thing costs-down from day one.',
   false, now() - interval '2 days'),
  ('20000000-0000-4000-8000-000000000002',
   '10000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000003',
   'Suggestion: add a per-region changelog so people can see where greenness changed and when.',
   true, now() - interval '1 day'),
  ('20000000-0000-4000-8000-000000000003',
   '10000000-0000-4000-8000-000000000002',
   '00000000-0000-4000-8000-000000000001',
   'Love this. Volunteers should be able to log a feeding without a network connection and sync later.',
   false, now() - interval '3 days'),
  ('20000000-0000-4000-8000-000000000004',
   '10000000-0000-4000-8000-000000000002',
   '00000000-0000-4000-8000-000000000002',
   'Suggestion: expose a simple public map of feeding points so gaps are obvious at a glance.',
   true, now() - interval '2 days')
on conflict (id) do nothing;

insert into public.upvotes (project_id, user_id)
values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003')
on conflict do nothing;

-- Keep the demo directory order stable (comment inserts bump updated_at).
update public.projects set updated_at = now() - interval '1 hour'
  where id = '10000000-0000-4000-8000-000000000001';
update public.projects set updated_at = now() - interval '3 hours'
  where id = '10000000-0000-4000-8000-000000000002';

-- ---------------------------------------------------------------------------
-- M3: roles + activity log
-- ---------------------------------------------------------------------------

insert into public.project_roles (project_id, user_id, granted_by, role)
values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'maintainer'),
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'fact_editor'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', 'maintainer'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002', 'fact_editor')
on conflict (project_id, user_id, role) do nothing;

insert into public.activity_log (id, project_id, actor_id, action, meta, created_at)
values
  ('30000000-0000-4000-8000-000000000001',
   '10000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000001',
   'project_created', '{"status":"idea"}', now() - interval '6 days'),
  ('30000000-0000-4000-8000-000000000002',
   '10000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000001',
   'status_changed', '{"old_status":"idea","new_status":"active"}', now() - interval '5 days'),
  ('30000000-0000-4000-8000-000000000003',
   '10000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000001',
   'role_granted', '{"role":"fact_editor","user_id":"00000000-0000-4000-8000-000000000003"}', now() - interval '5 days'),
  ('30000000-0000-4000-8000-000000000004',
   '10000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000003',
   'fact_sheet_updated',
   '{"field":"tech_stack","old":["Python","PostGIS","Leaflet"],"new":["Python","PostGIS","Leaflet","DuckDB"]}',
   now() - interval '4 days'),
  ('30000000-0000-4000-8000-000000000005',
   '10000000-0000-4000-8000-000000000002',
   '00000000-0000-4000-8000-000000000002',
   'project_created', '{"status":"idea"}', now() - interval '4 days'),
  ('30000000-0000-4000-8000-000000000006',
   '10000000-0000-4000-8000-000000000002',
   '00000000-0000-4000-8000-000000000002',
   'status_changed', '{"old_status":"idea","new_status":"needs-repo"}', now() - interval '3 days')
on conflict (id) do nothing;

-- keep project.updated_at stable after the activity inserts above
update public.projects set updated_at = now() - interval '1 hour'
  where id = '10000000-0000-4000-8000-000000000001';
update public.projects set updated_at = now() - interval '3 hours'
  where id = '10000000-0000-4000-8000-000000000002';

-- ---------------------------------------------------------------------------
-- 0004: more demo projects (so the directory paginates), moderation + flags
-- ---------------------------------------------------------------------------

-- ids are 10000000-0000-4000-8000-0000000000NN; users 1/2/3 rotate as proposers.
insert into public.projects (
  id, slug, title, summary, body, status, tech_stack, help_needed,
  proposer_id, featured, created_at, updated_at
)
select
  ('10000000-0000-4000-8000-' || lpad(v.n::text, 12, '0'))::uuid,
  v.slug, v.title, v.summary,
  v.summary || E'\n\nThis is a seeded demo project: it exists so the directory, filters and pagination have something to chew on.',
  v.status,
  v.tech::text[], v.help::text[],
  ('00000000-0000-4000-8000-' || lpad(((v.n % 3) + 1)::text, 12, '0'))::uuid,
  false,
  now() - (v.age_days || ' days')::interval,
  now() - (v.age_days || ' days')::interval + interval '2 hours'
from (values
  (3,  'open-bus-times',        'Open Bus Times',           'Crowd-sourced real-time arrival predictions for buses that have no official feed.', 'idea',       '{"Go","GTFS"}',              '{"Backend","Data"}',            2),
  (4,  'seed-library-network',  'Seed Library Network',     'A lending-library map for heirloom seeds, run by neighbourhood gardeners.',            'idea',       '{"Next.js","Maps"}',         '{"Design","Community"}',        3),
  (5,  'clinic-queue-sms',      'Clinic Queue by SMS',      'Let patients join a clinic queue by text message and get pinged when it is their turn.', 'needs-repo', '{"Twilio","Node"}',          '{"Backend","Translation"}',     5),
  (6,  'plain-language-forms',  'Plain-Language Forms',     'Rewrite government forms in plain language and publish side-by-side comparisons.',      'active',     '{"Astro","Markdown"}',       '{"Writers","Accessibility"}',   9),
  (7,  'tide-table-api',        'Tide Table API',           'A tiny open API for tide predictions at small harbours that official sources skip.',   'shipped',    '{"Rust","SQLite"}',          '{"Docs"}',                      40),
  (8,  'braille-label-maker',   'Braille Label Maker',      'Print-ready braille labels for medicine boxes from a photo of the packaging.',          'active',     '{"Python","OCR"}',           '{"ML","Accessibility"}',        12),
  (9,  'repair-cafe-finder',    'Repair Cafe Finder',       'Find and schedule visits to local repair cafes; volunteers manage their own listings.', 'sponsored',  '{"SvelteKit"}',              '{"Frontend"}',                  18),
  (10, 'flood-sensor-mesh',     'Flood Sensor Mesh',        'Low-cost LoRa water-level sensors with an open dashboard for river communities.',      'needs-repo', '{"Embedded","LoRa"}',        '{"Hardware","Firmware"}',       7),
  (11, 'school-lunch-waste',    'School Lunch Waste Tracker','Weigh and chart food waste in school canteens to cut it in half within a term.',       'paused',     '{"Flutter"}',                '{"Mobile app"}',                60),
  (12, 'eviction-help-bot',     'Eviction Help Bot',        'A chatbot that explains tenant rights and drafts a response to eviction notices.',       'idea',       '{"LLM","Next.js"}',          '{"Legal review","Design"}',     1),
  (13, 'wildfire-evac-routes',  'Wildfire Evacuation Routes','Offline-friendly evacuation route maps that update as roads close.',                   'active',     '{"PostGIS","PWA"}',          '{"GIS","Frontend"}',            21),
  (14, 'sign-language-dict',    'Sign Language Dictionary', 'Community-contributed video dictionary for a regional sign language.',                 'idea',       '{"Video","Next.js"}',        '{"Contributors"}',              2),
  (15, 'open-pantry-map',       'Open Pantry Map',          'Real-time stock levels for community fridges and food pantries.',                       'shipped',    '{"Supabase","React"}',       '{"Outreach"}',                  75),
  (16, 'microgrant-ledger',     'Microgrant Ledger',        'Transparent ledger for small community grants so every dollar is traceable.',           'idea',       '{"Postgres"}',               '{"Backend","Finance"}',         4),
  (17, 'bike-theft-heatmap',    'Bike Theft Heatmap',       'Anonymous theft reports aggregated into a heatmap for better lock-up advice.',          'needs-repo', '{"Python","Leaflet"}',       '{"Data","Design"}',             6),
  (18, 'old-radio-archive',     'Old Radio Archive',        'Digitise and transcribe community radio recordings from the 70s and 80s.',              'archived',   '{"Whisper","S3"}',           '{"Maintainer"}',                50),
  (19, 'pollinator-counts',     'Pollinator Counts',        'Citizen-science pollinator surveys with photo verification.',                           'archived',   '{"React Native"}',           '{"Maintainer","ML"}',           10),
  (20, 'neighbourhood-tool-share','Neighbourhood Tool Share','Borrow a drill from the street over; track returns with QR stickers.',                  'active',     '{"Next.js","QR"}',           '{"Frontend"}',                  14),
  (21, 'bilingual-storybooks',  'Bilingual Storybooks',     'Generate and illustrate bilingual children''s stories with local volunteer narrators.', 'idea',       '{"LLM","Audio"}',            '{"Illustrators","Translation"}',3),
  (22, 'heat-wave-checkins',    'Heat Wave Check-ins',      'Automated welfare check-ins for isolated neighbours during extreme heat.',              'paused',     '{"Twilio"}',                 '{"Volunteers"}',                33),
  (23, 'civic-budget-explorer', 'Civic Budget Explorer',    'Interactive explorer for city budgets, from a CSV to a story in minutes.',              'active',     '{"D3","Observable"}',        '{"Data viz"}',                  16),
  (24, 'first-aid-flashcards',  'First Aid Flashcards',     'Offline spaced-repetition flashcards for first-aid certification.',                     'idea',       '{"Kotlin"}',                 '{"Medical review"}',            8),
  (25, 'ocean-plastic-tagger',  'Ocean Plastic Tagger',     'Crowdsourced labelling of beach-clean-up photos to train a debris detector.',           'needs-repo', '{"PyTorch","Label Studio"}', '{"ML"}',                        11),
  (26, 'solar-co-op-planner',   'Solar Co-op Planner',      'Plan a neighbourhood solar co-op: roof analysis, quotes, and shared-cost maths.',       'sponsored',  '{"Next.js","GIS"}',          '{"Energy expert"}',             27),
  (27, 'spammy-crypto-thing',   'Totally Legit Moon Coin',  'Buy now!!! (seeded as a hidden, moderated example project)',                            'idea',       '{}',                         '{}',                            5)
) as v(n, slug, title, summary, status, tech, help, age_days)
on conflict (id) do nothing;

-- moderation demo: project 27 is hidden
update public.projects
  set hidden_at = now() - interval '2 days', hidden_reason = 'Spam / promotional content'
  where id = '10000000-0000-4000-8000-000000000027';

-- a few tags for the new projects (cycled through the curated list)
insert into public.project_tags (project_id, tag_id)
select p.id, t.id
from public.projects p
join lateral (
  select id from public.tags order by slug offset (right(p.id::text, 12)::int % 12) limit 3
) t on true
where p.id::text ~ '^10000000-0000-4000-8000-0000000000[0-9]{2}$'
  and right(p.id::text, 12)::int between 3 and 26
on conflict do nothing;

-- Upvotes. Project 3 sits at exactly 2 (idea): one more upvote auto-promotes it.
-- Idea projects here stay <= 2 so seeding does not auto-promote anything.
insert into public.upvotes (project_id, user_id)
values
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000016', '00000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000020', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000020', '00000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000001')
on conflict do nothing;

-- Comments, incl. a hidden one (moderated) that has been flagged.
insert into public.comments (id, project_id, user_id, body, is_suggestion, created_at, hidden_at, hidden_reason)
values
  ('20000000-0000-4000-8000-000000000005',
   '10000000-0000-4000-8000-000000000003',
   '00000000-0000-4000-8000-000000000003',
   'Suggestion: start with one city that already publishes GTFS-realtime so we can validate predictions.',
   true, now() - interval '20 hours', null, null),
  ('20000000-0000-4000-8000-000000000006',
   '10000000-0000-4000-8000-000000000003',
   '00000000-0000-4000-8000-000000000002',
   'BUY CHEAP WATCHES at example.invalid !!!',
   false, now() - interval '30 hours', now() - interval '28 hours', 'Spam'),
  ('20000000-0000-4000-8000-000000000007',
   '10000000-0000-4000-8000-000000000012',
   '00000000-0000-4000-8000-000000000002',
   'Please involve a tenant-rights lawyer early; wrong advice here can hurt people.',
   false, now() - interval '5 hours', null, null)
on conflict (id) do nothing;

-- Flags: open (project + comment), dismissed, actioned.
insert into public.flags (id, item_type, item_id, user_id, reason, status, resolved_by, resolved_at, created_at)
values
  ('40000000-0000-4000-8000-000000000001', 'project', '10000000-0000-4000-8000-000000000027',
   '00000000-0000-4000-8000-000000000002', 'Looks like crypto spam', 'actioned',
   '00000000-0000-4000-8000-000000000001', now() - interval '2 days', now() - interval '3 days'),
  ('40000000-0000-4000-8000-000000000002', 'comment', '20000000-0000-4000-8000-000000000006',
   '00000000-0000-4000-8000-000000000003', 'Spam link', 'actioned',
   '00000000-0000-4000-8000-000000000001', now() - interval '28 hours', now() - interval '29 hours'),
  ('40000000-0000-4000-8000-000000000003', 'comment', '20000000-0000-4000-8000-000000000004',
   '00000000-0000-4000-8000-000000000003', 'Feels off-topic', 'dismissed',
   '00000000-0000-4000-8000-000000000001', now() - interval '1 day', now() - interval '2 days'),
  ('40000000-0000-4000-8000-000000000004', 'project', '10000000-0000-4000-8000-000000000012',
   '00000000-0000-4000-8000-000000000003', 'Legal advice without a lawyer: potentially harmful', 'open',
   null, null, now() - interval '4 hours'),
  ('40000000-0000-4000-8000-000000000005', 'comment', '20000000-0000-4000-8000-000000000007',
   '00000000-0000-4000-8000-000000000001', 'Test report (open)', 'open',
   null, null, now() - interval '3 hours')
on conflict (id) do nothing;

-- Activity for the new projects (project_created for all, plus a few lifecycle events).
insert into public.activity_log (id, project_id, actor_id, action, meta, created_at)
select
  ('30000000-0000-4000-8000-' || lpad((100 + right(p.id::text, 12)::int)::text, 12, '0'))::uuid,
  p.id, p.proposer_id, 'project_created', '{"status":"idea"}'::jsonb, p.created_at
from public.projects p
where p.id::text ~ '^10000000-0000-4000-8000-0000000000[0-9]{2}$'
  and right(p.id::text, 12)::int between 3 and 27
on conflict (id) do nothing;

insert into public.activity_log (id, project_id, actor_id, action, meta, created_at)
values
  -- archived long ago (anyone may continue it) vs. just now (team only)
  ('30000000-0000-4000-8000-000000000201', '10000000-0000-4000-8000-000000000018',
   '00000000-0000-4000-8000-000000000003', 'status_changed',
   '{"old_status":"active","new_status":"archived"}', now() - interval '30 days'),
  ('30000000-0000-4000-8000-000000000202', '10000000-0000-4000-8000-000000000019',
   '00000000-0000-4000-8000-000000000001', 'status_changed',
   '{"old_status":"active","new_status":"archived"}', now() - interval '2 days'),
  ('30000000-0000-4000-8000-000000000203', '10000000-0000-4000-8000-000000000006',
   '00000000-0000-4000-8000-000000000003', 'status_changed',
   '{"old_status":"idea","new_status":"active"}', now() - interval '8 days'),
  ('30000000-0000-4000-8000-000000000204', '10000000-0000-4000-8000-000000000005',
   null, 'auto_promoted',
   '{"old_status":"idea","new_status":"needs-repo","upvotes":3,"threshold":3}', now() - interval '4 days'),
  ('30000000-0000-4000-8000-000000000205', '10000000-0000-4000-8000-000000000027',
   '00000000-0000-4000-8000-000000000001', 'item_hidden',
   '{"item_type":"project","item_id":"10000000-0000-4000-8000-000000000027","reason":"Spam / promotional content"}', now() - interval '2 days')
on conflict (id) do nothing;

-- Re-assert stable ordering after comment/upvote side effects.
update public.projects set updated_at = now() - interval '5 hours'
  where id = '10000000-0000-4000-8000-000000000012';
update public.projects set updated_at = now() - interval '20 hours'
  where id = '10000000-0000-4000-8000-000000000003';

select set_config('app.skip_activity_log', '', false);
