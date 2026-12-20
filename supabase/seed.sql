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

-- ===========================================================================
-- COMMUNITY SEED (0005..0010): a living workshop.
--   * 26 more demo people across all 16 lenses, skills, availability
--   * 12 new ideas + rich typed threads, lens-tagged replies, decisions, retros
--   * needs, offers, teams, milestones, tasks, updates, endorsements, follows
--   * one muted user, one post held for moderation, notifications
-- Everything is keyed by fixed ids or md5('<kind>:<key>')::uuid so re-running
-- the file is a no-op (ON CONFLICT DO NOTHING / NOT EXISTS).
-- Triggers stay ON: counters, notifications, ledger and activity rows are real.
-- Demo identities impersonate auth.uid() through the request.jwt.claim GUC for
-- the few RPC calls (respond_to_offer) that check it.
-- ===========================================================================

create or replace function pg_temp.u(n int) returns uuid language sql immutable as
  $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.pj(n int) returns uuid language sql immutable as
  $$ select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.k(kind text, key text) returns uuid language sql immutable as
  $$ select md5(kind || ':' || key)::uuid $$;
create or replace function pg_temp.dz(slug text) returns smallint language sql stable as
  $$ select id from public.disciplines where public.disciplines.slug = $1 $$;
create or replace function pg_temp.ago(hours numeric) returns timestamptz language sql stable as
  $$ select now() - make_interval(secs => (hours * 3600)::float8) $$;

select set_config('app.skip_activity_log', '', false);

-- ---------------------------------------------------------------------------
-- People (ids ...0004 .. ...0029). Inserting into auth.users fires handle_new_user.
-- ---------------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token,
  raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at
)
select pg_temp.u(v.n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       v.handle || '@build4good.local', '', now(), '', '', '', '', '', '', '', '',
       '{"provider":"email","providers":["email"]}', jsonb_build_object('name', v.name),
       false, now(), now()
from (values
  (4,  'Meera Kapoor',     'meera'),   (5,  'Tomas Reyes',      'tomas'),
  (6,  'Asha Nair',        'asha'),    (7,  'Dev Sharma',       'dev'),
  (8,  'Lin Wei',          'lin'),     (9,  'Priya Desai',      'priya'),
  (10, 'Omar Haddad',      'omar'),    (11, 'Sofia Marin',      'sofia'),
  (12, 'Kwame Asante',     'kwame'),   (13, 'Hana Tanaka',      'hana'),
  (14, 'Mateo Lopez',      'mateo'),   (15, 'Ingrid Berg',      'ingrid'),
  (16, 'Jamal Parker',     'jamal'),   (17, 'Rosa Vega',        'rosa'),
  (18, 'Nikhil Gupta',     'nikhil'),  (19, 'Chloe Fontaine',   'chloe'),
  (20, 'Samir Qureshi',    'samir'),   (21, 'Yuki Ota',         'yuki'),
  (22, 'Elena Zorn',       'elena'),   (23, 'Tunde Bello',      'tunde'),
  (24, 'Mei Chen',         'mei'),     (25, 'Ben Jacobs',       'ben'),
  (26, 'Fatima Said',      'fatima'),  (27, 'Oliver Knight',    'oliver'),
  (28, 'Casey Newcomer',   'casey'),   (29, 'Pete Promo',       'petepromo')
) as v(n, name, handle)
on conflict (id) do nothing;

-- readable handles + profiles (as the table owner; client guards do not apply)
update public.users u set
  handle = v.handle, headline = v.headline, bio = v.bio, location = v.location,
  timezone = v.tz, availability = v.avail, availability_hours_week = v.hrs,
  looking_for = v.looking::text[], is_discoverable = true,
  onboarding_completed_at = now() - interval '30 days',
  created_at = now() - make_interval(days => v.age_days)
from (values
  (1,  'ada',      'Software engineer, geospatial hobbyist',         'Builds open mapping tools. Happy to review code and architecture sketches.', 'Cambridge, UK',   'Europe/London',        'limited', 4,  '{teammates,feedback}', 120),
  (2,  'grace',    'Programme manager for community tech',           'Runs volunteer programmes and keeps projects moving.',                       'New York, USA',  'America/New_York',     'open',    5,  '{volunteers,mentees}', 120),
  (3,  'linus',    'Systems and DevOps',                             'Keeps small services cheap and boring to run.',                              'Helsinki, Finland','Europe/Helsinki',    'limited', 3,  '{feedback}',           120),
  (4,  'meera',    'Privacy counsel (GDPR, data protection)',        'Privacy lawyer. I give peer input on data protection questions, not formal advice.', 'Lisbon, Portugal', 'Europe/Lisbon',    'limited', 2,  '{feedback,mentees}',   95),
  (5,  'tomas',    'Urban planner and architect',                    'Spatial planning, public space and building code. Not a coder, curious how software meets streets.', 'Valencia, Spain', 'Europe/Madrid', 'open', 4, '{teammates,feedback}', 90),
  (6,  'asha',     'Design student, service design',                 'Final-year design student looking for real problems to practise on.',        'Bengaluru, India','Asia/Kolkata',      'open',    6,  '{mentor,teammates}',   70),
  (7,  'dev',      'Frontend developer',                             'React and accessibility-minded UI. I like turning sketches into working screens.', 'Pune, India', 'Asia/Kolkata', 'open', 5, '{teammates,volunteers}', 100),
  (8,  'lin',      'NGO lead and grant writer',                      'Runs a small food-security NGO. Knows what funders ask for.',                'Taipei, Taiwan', 'Asia/Taipei',        'limited', 3,  '{funding,teammates}', 85),
  (9,  'priya',    'Epidemiologist',                                 'Public-health data, surveillance and study design.',                         'Nairobi, Kenya', 'Africa/Nairobi',     'limited', 3,  '{feedback}',           80),
  (10, 'omar',     'Embedded and IoT engineer',                      'LoRa, low-power sensing, field deployments.',                                'Amman, Jordan',  'Asia/Amman',         'limited', 4,  '{teammates,mentees}', 75),
  (11, 'sofia',    'Translator and localisation lead',               'Spanish, Portuguese, Catalan. Localisation workflows and glossaries.',       'Barcelona, Spain','Europe/Madrid',     'open',    4,  '{volunteers}',         88),
  (12, 'kwame',    'Accessibility auditor',                          'WCAG audits and assistive-tech testing. Screen reader daily driver.',        'Accra, Ghana',   'Africa/Accra',       'limited', 3,  '{feedback}',           92),
  (13, 'hana',     'Technical writer and storyteller',               'Plain-language docs, case studies and launch posts.',                        'Osaka, Japan',   'Asia/Tokyo',         'open',    3,  '{teammates}',          60),
  (14, 'mateo',    'Data scientist',                                 'Forecasting, classification, honest evaluation.',                            'Mexico City, Mexico','America/Mexico_City','limited', 4, '{teammates,mentees}', 99),
  (15, 'ingrid',   'GIS analyst',                                    'Remote sensing, OpenStreetMap and cartography.',                             'Bergen, Norway', 'Europe/Oslo',        'limited', 3,  '{teammates}',          110),
  (16, 'jamal',    'Community organiser',                            'Neighbourhood organiser. I know who actually shows up on a Saturday.',       'Detroit, USA',   'America/Detroit',    'open',    6,  '{volunteers,teammates}', 105),
  (17, 'rosa',     'Housing and tenancy lawyer',                     'Tenant-side housing law. Peer input only, never a substitute for local counsel.', 'Madrid, Spain', 'Europe/Madrid', 'limited', 2, '{feedback}',          101),
  (18, 'nikhil',   'Backend engineer',                               'Postgres, queues, reliability. Likes small, boring architectures.',          'Hyderabad, India','Asia/Kolkata',      'open',    5,  '{teammates,mentees}', 77),
  (19, 'chloe',    'UX researcher',                                  'Field interviews and usability studies with people tech usually skips.',     'Montreal, Canada','America/Toronto',   'limited', 3,  '{feedback,teammates}', 83),
  (20, 'samir',    'Teacher and education technologist',             'Ten years in classrooms. Knows what survives a real school day.',            'Lahore, Pakistan','Asia/Karachi',      'open',    4,  '{volunteers,feedback}', 66),
  (21, 'yuki',     'Mobile developer',                               'Offline-first Android and React Native.',                                    'Kyoto, Japan',   'Asia/Tokyo',         'limited', 4,  '{teammates}',          90),
  (22, 'elena',    'Product manager',                                'Scoping, roadmaps and getting volunteer teams to a first release.',          'Berlin, Germany','Europe/Berlin',      'open',    5,  '{teammates,mentees}', 97),
  (23, 'tunde',    'Environmental scientist',                        'Ecology, land use and agriculture. Field data is my daily bread.',           'Lagos, Nigeria', 'Africa/Lagos',       'limited', 3,  '{feedback}',           88),
  (24, 'mei',      'Accountant and financial modeller',              'Budgets, grant reporting and unit economics for small organisations.',       'Singapore',      'Asia/Singapore',     'limited', 2,  '{feedback,funding}',   82),
  (25, 'ben',      'Clinician (primary care)',                       'GP by day. I flag clinical-safety issues, as peer input only.',              'Manchester, UK', 'Europe/London',      'limited', 2,  '{feedback}',           79),
  (26, 'fatima',   'Humanitarian logistics',                         'Disaster response and supply chains in low-connectivity settings.',          'Amman, Jordan',  'Asia/Amman',         'open',    4,  '{teammates,volunteers}', 73),
  (27, 'oliver',   'Structural engineer',                            'Resilient and low-carbon building. Chartered, peer input only.',             'Leeds, UK',      'Europe/London',      'limited', 2,  '{feedback,mentees}', 94),
  (28, 'casey',    'New here, just looking around',                  null,                                                                         null,             null,                 'open',    1,  '{mentor}',             0),
  (29, 'petepromo','Promo account (demo of a muted user)',           null,                                                                         null,             null,                 'open',    1,  '{}',                   12)
) as v(n, handle, headline, bio, location, tz, avail, hrs, looking, age_days)
where u.id = pg_temp.u(v.n);

-- skills (lens evidence). level 1-4.
insert into public.member_skills (user_id, skill_id, level, years, hours_per_week, open_to_mentor)
select pg_temp.u(v.n), s.id, v.lvl, v.yrs, v.hrs, v.mentor
from (values
  (1,'fullstack',4,12,4,true),(1,'gis',3,6,2,false),(1,'frontend',3,10,2,false),
  (2,'project-management',4,9,5,true),(2,'volunteer-coordination',4,7,3,true),
  (3,'devops',4,15,3,true),(3,'backend',4,15,2,false),
  (4,'data-privacy-law',4,11,2,true),(4,'compliance',3,8,1,false),
  (5,'urban-planning',4,14,3,true),(5,'architecture',4,14,2,false),(5,'gis',2,3,1,false),
  (6,'ux-design',2,2,5,false),(6,'design-research',2,2,3,false),
  (7,'frontend',4,8,5,true),(7,'fullstack',3,6,3,false),
  (8,'grant-writing',4,9,3,true),(8,'fundraising',4,9,2,false),(8,'community-organising',3,6,1,false),
  (9,'epidemiology',4,10,3,true),(9,'public-health',4,10,2,false),(9,'statistics',3,8,1,false),
  (10,'iot',4,9,4,true),(10,'embedded',4,9,3,false),(10,'electronics',3,9,2,false),
  (11,'translation',4,12,4,true),(11,'localisation',4,10,3,false),
  (12,'wcag-auditing',4,8,3,true),(12,'assistive-tech',3,8,2,false),
  (13,'technical-writing',4,7,3,true),(13,'storytelling',3,6,2,false),
  (14,'machine-learning',4,8,4,true),(14,'data-viz',3,6,2,false),(14,'statistics',3,8,1,false),
  (15,'gis',4,10,3,true),(15,'openstreetmap',4,8,2,false),(15,'remote-sensing',3,6,2,false),
  (16,'community-organising',4,12,6,true),(16,'volunteer-coordination',4,12,3,false),
  (17,'housing-tenancy-law',4,13,2,true),(17,'nonprofit-law',3,8,1,false),
  (18,'backend',4,9,5,true),(18,'databases',4,9,3,false),(18,'devops',3,6,2,false),
  (19,'user-research',4,8,3,true),(19,'field-research',3,6,2,false),
  (20,'education',4,10,4,true),(20,'civic-tech',2,3,1,false),
  (21,'mobile',4,8,4,true),
  (22,'product-management',4,9,5,true),(22,'project-management',3,7,2,false),
  (23,'environment',4,10,3,true),(23,'agriculture',3,7,2,false),(23,'academic-research',3,8,1,false),
  (24,'accounting',4,10,2,false),(24,'financial-modelling',4,8,2,false),
  (25,'clinical',4,12,2,false),(25,'mental-health',2,4,1,false),
  (26,'humanitarian',4,11,4,true),(26,'disaster-response',4,9,3,false),
  (27,'structural-engineering',4,13,2,true),(27,'sustainable-building',3,8,2,false)
) as v(n, slug, lvl, yrs, hrs, mentor)
join public.skills s on s.slug = v.slug
on conflict do nothing;

update public.users set is_moderator = true where id = pg_temp.u(2);

-- ---------------------------------------------------------------------------
-- 12 new ideas (ids ...0101 .. ...0112) across every lifecycle stage
-- ---------------------------------------------------------------------------

insert into public.projects (id, slug, title, summary, body, status, tech_stack, help_needed, proposer_id, featured, created_at, updated_at)
select pg_temp.pj(v.n), v.slug, v.title, v.summary, v.body, v.status, v.tech::text[], v.help::text[],
       pg_temp.u(v.proposer), v.featured, pg_temp.ago(v.age_days * 24), pg_temp.ago(v.age_days * 24 - 2)
from (values
  (101, 'community-fridge-routing', 'Community Fridge Routing',
   'Route surplus food from shops to community fridges before it spoils, using volunteers already on the move.',
   E'Shops throw away good food at closing time while community fridges sit empty two streets away. This idea matches surplus to nearby fridges and volunteer drivers.\n\nThe first version is a shared board and an SMS ping, not an app: a shop posts what is left, the nearest volunteer gets a text, a fridge steward confirms drop-off.\n\nOpen questions: food-safety rules, who is liable for a donation, and how to keep it working when the one coordinator is away.',
   'active', '{"Postgres","SMS","Maps"}', '{"Legal review","Mobile app","Field volunteers"}', 16, true, 21),
  (102, 'accessible-transit-maps', 'Accessible Transit Maps',
   'Step-free routes and working-lift status for stations, built with wheelchair users and transit staff.',
   E'Most journey planners say a station is "accessible" and stop there. People who use wheelchairs, prams or crutches need to know whether the lift works today, where the ramp starts and how far the step-free route is.\n\nThis idea collects that detail from riders and operators, keeps it fresh, and publishes it as open data plus a simple map.',
   'active', '{"OpenStreetMap","GTFS","Leaflet"}', '{"Accessibility","GIS","Design"}', 12, true, 30),
  (103, 'rural-telehealth-kiosk', 'Rural Telehealth Kiosk',
   'A solar-powered kiosk that connects remote villages to a nurse by low-bandwidth video and basic vitals.',
   E'Many villages are a half-day from the nearest clinic. A kiosk with a blood-pressure cuff, a pulse oximeter and a patient-friendly screen could let a nurse triage by video and decide who needs the long trip.\n\nThe hard parts are not only technical: clinical safety, consent, data protection and what happens when the connection drops mid-consultation.',
   'needs-repo', '{"WebRTC","Embedded","Solar"}', '{"Clinical review","Hardware","Privacy"}', 9, false, 18),
  (104, 'refugee-skills-passport', 'Refugee Skills Passport',
   'A portable, verifiable record of skills and qualifications for people whose paperwork did not survive the journey.',
   E'Qualified nurses drive taxis and engineers stack shelves because nobody can verify what they know. A skills passport lets trusted organisations attest to a person''s experience and lets the person share only what they choose.\n\nPrivacy is the whole point: the person owns the record, and attestations can be revoked.',
   'idea', '{"Verifiable credentials","Next.js"}', '{"Legal review","Privacy","Translation"}', 26, false, 9),
  (105, 'flood-resilient-housing-kit', 'Flood-Resilient Housing Kit',
   'Open building details for low-cost homes that survive seasonal floods, from raised plinths to drainage.',
   E'Every flood season, families in delta regions rebuild the same way and lose the same walls. There are good designs and building-code notes scattered across PDFs.\n\nThis idea gathers them into a plain-language, illustrated kit that local builders can follow, with a cost calculator.',
   'idea', '{"Markdown","Calculators"}', '{"Architecture","Structural review","Writers","Translation"}', 5, false, 12),
  (106, 'grant-writing-copilot', 'Grant-Writing Copilot',
   'Checklists and reusable answers that help small NGOs write fundable applications without a consultant.',
   E'Small organisations lose funding because the application, not the work, was weak. A structured workspace with funder-specific checklists, reusable organisation facts and budget templates could level that field.\n\nThe tool should never invent facts: every claim links to evidence the organisation supplied.',
   'sponsored', '{"Next.js","LLM","Postgres"}', '{"Funding","Writers","Frontend"}', 8, false, 45),
  (107, 'school-garden-curriculum', 'School Garden Curriculum',
   'Seasonal lesson plans that turn a patch of school ground into maths, biology and lunch.',
   E'Teachers want to run a garden but lack time to plan lessons. This idea shares tested, curriculum-aligned plans by season, with materials lists that cost almost nothing.\n\nShipped: the first term of plans is live and has been used in 14 classrooms.',
   'shipped', '{"Markdown","Static site"}', '{"Educators","Translation"}', 20, false, 120),
  (108, 'noise-complaint-mapper', 'Noise Complaint Mapper',
   'Turn scattered noise complaints into a map councils can act on.',
   E'Residents file noise complaints one by one and nothing connects them. Mapping complaints by time and place shows the pattern that justifies action.\n\nCareful with privacy: reporters must never be identifiable.',
   'idea', '{"PostGIS","Next.js"}', '{"Privacy","GIS"}', 15, false, 6),
  (109, 'volunteer-shift-swap', 'Volunteer Shift Swap',
   'A tiny shift board for volunteer-run shops and kitchens so a missed shift does not mean a closed door.',
   E'Volunteer rotas live in group chats and break when someone is ill. A shift swap board with SMS reminders keeps the doors open without a coordinator on call.',
   'needs-repo', '{"SMS","SvelteKit"}', '{"Frontend","Community"}', 2, false, 25),
  (110, 'rainwater-harvest-planner', 'Rainwater Harvest Planner',
   'Size a rainwater tank for a roof and a rainfall record, in five minutes, with honest uncertainty.',
   E'Households guess tank sizes and either overspend or run dry. A planner that takes roof area, rainfall history and daily use and shows how often the tank would be empty is enough to make a good decision.',
   'active', '{"TypeScript","Open data"}', '{"Data","Design"}', 23, false, 35),
  (111, 'community-radio-alerts', 'Community Radio Alerts',
   'Let local radio stations push flood and heat alerts to people with no data plan.',
   E'In many places the radio is the only thing that works in an emergency. This idea gives small stations a simple tool to broadcast structured alerts in local languages and mirror them to SMS.',
   'idea', '{"Radio","SMS","Translation"}', '{"Hardware","Translation","Humanitarian"}', 26, false, 4),
  (112, 'local-election-explainer', 'Local Election Explainer',
   'Plain-language explainers for local ballots: what the office does, who is running, what it costs.',
   E'Turnout in local elections is low partly because ballots are baffling. Short, neutral explainers written with local journalists and civics teachers can change that.',
   'paused', '{"Markdown","Static site"}', '{"Writers","Research"}', 13, false, 70)
) as v(n, slug, title, summary, body, status, tech, help, proposer, featured, age_days)
on conflict (id) do nothing;

insert into public.project_tags (project_id, tag_id)
select pg_temp.pj(v.n), t.id
from (values
  (101,'community'),(101,'environment'),(101,'mobile'),
  (102,'accessibility'),(102,'open-data'),(102,'gis'),
  (103,'health'),(103,'embedded'),(103,'security'),
  (104,'community'),(104,'security'),(104,'education'),
  (105,'environment'),(105,'community'),(105,'open-data'),
  (106,'community'),(106,'ml'),(106,'full-stack'),
  (107,'education'),(107,'environment'),(107,'community'),
  (108,'gis'),(108,'data'),(108,'community'),
  (109,'community'),(109,'mobile'),
  (110,'environment'),(110,'data'),(110,'open-data'),
  (111,'community'),(111,'accessibility'),(111,'embedded'),
  (112,'education'),(112,'open-data')
) as v(n, slug)
join public.tags t on t.slug = v.slug
on conflict do nothing;

-- Links (repo / demo / docs) for building ideas
insert into public.project_links (id, project_id, kind, label, url, added_by)
values
  (pg_temp.k('link','101-repo'), pg_temp.pj(101), 'repo', 'Source code', 'https://github.com/example/fridge-routing', pg_temp.u(16)),
  (pg_temp.k('link','102-demo'), pg_temp.pj(102), 'demo', 'Prototype map', 'https://example.org/accessible-transit-demo', pg_temp.u(12)),
  (pg_temp.k('link','102-docs'), pg_temp.pj(102), 'docs', 'Data collection guide', 'https://example.org/accessible-transit-guide', pg_temp.u(12)),
  (pg_temp.k('link','107-site'), pg_temp.pj(107), 'demo', 'Lesson plans', 'https://example.org/school-garden', pg_temp.u(20)),
  (pg_temp.k('link','110-repo'), pg_temp.pj(110), 'repo', 'Source code', 'https://github.com/example/rainwater-planner', pg_temp.u(23))
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Forum: typed threads (OP body included), then lens-tagged replies
-- ---------------------------------------------------------------------------

create temp table if not exists seed_threads (
  tkey text, proj int, type text, title text, author int, age_h numeric,
  pinned boolean, op_body text, op_lens text, wanted text[]
);
truncate seed_threads;
insert into seed_threads values
 ('forest-sources', 1, 'question', 'Which satellite source should the greenness index start with?', 1, 118, false,
  'We need one imagery source for the first release. Sentinel-2 looks right on paper, but I would like a second opinion before we commit the pipeline to it. What would you pick, and what could go wrong?', 'software', null),
 ('forest-field', 1, 'critique_request', 'Critique: the volunteer field-report form', 1, 70, false,
  'Here is the first draft of the field-report form (photo, canopy cover estimate, notes). Volunteers will fill it in outdoors, on a phone, often in sunlight. Where does it fall down?', 'software', '{design,accessibility}'),
 ('forest-licence', 1, 'discussion', 'Decision: open data under CC BY 4.0, code under MIT', 2, 60, true,
  'Proposal that we settled in the call: the greenness dataset is published under CC BY 4.0 and all code under MIT. Anyone disagreeing, say so here. Meera has already weighed in on edge cases.', 'project-mgmt', null),
 ('dogs-offline', 2, 'discussion', 'Offline-first logging on cheap phones', 2, 80, false,
  'Feeders often have no signal and phones with 2 GB of storage. Logging a feeding must work offline and sync later without duplicates. How would you structure it?', 'project-mgmt', null),
 ('dogs-vet', 2, 'expert_wanted', 'Vet or clinical input: what should a "needs medical help" flag capture?', 2, 55, false,
  'We want feeders to flag a dog that needs help, in under 20 seconds. What is the minimum information a vet or clinician needs to decide whether to come out?', 'project-mgmt', '{health}'),
 ('evict-legal', 12, 'expert_wanted', 'Is it safe for a bot to draft eviction responses?', 1, 100, false,
  'The idea is a chatbot that explains tenant rights and drafts a reply to an eviction notice. Rules differ by country and region. Where is the line between legal information and legal advice, and what must we never automate?', 'software', '{legal}'),
 ('evict-decision', 12, 'discussion', 'Decision: the bot explains rights and never files anything', 1, 40, true,
  'After the legal replies above: the bot explains rights in plain language, drafts text for the person to review, and never files or sends anything on their behalf. Every screen says it is general information.', 'software', null),
 ('evict-ux', 12, 'critique_request', 'Critique: first screen for someone who just received a notice', 1, 30, false,
  'A person who just got an eviction notice is scared and probably on a phone. Our first screen asks three questions. Is that too many? What would you change?', 'software', '{design,community}'),
 ('fridge-safety', 101, 'expert_wanted', 'Food-safety rules for redistributing surplus food', 16, 150, false,
  'Shops want to donate chilled and cooked food at closing time. What rules apply, who is liable for a donation, and what should we refuse to move?', 'community', '{legal,health}'),
 ('fridge-sms', 101, 'discussion', 'SMS first, app later?', 16, 120, false,
  'Our volunteers range from teenagers to retirees. I think a text message and a shared board will outperform an app for the first year. Poke holes in this.', 'community', null),
 ('fridge-decision', 101, 'discussion', 'Decision: SMS and a shared board before any app', 22, 100, true,
  'Agreed in the planning call: we ship an SMS ping plus a simple shared board first. An app is revisited once 30 volunteers use the board weekly.', 'project-mgmt', null),
 ('fridge-update', 101, 'update', 'Week 3: first 40 kg of food routed', 16, 26, false,
  'We routed 40 kg of bread and vegetables from two shops to three fridges this week. One drop-off was missed because the fridge steward was away; we are adding a backup contact.', 'community', null),
 ('transit-schema', 102, 'discussion', 'What should "step-free" mean in the data?', 12, 200, false,
  'Operators call a station accessible if a lift exists. Riders care whether the lift works today and how far the step-free route is. Let us define fields before we collect anything.', 'accessibility', null),
 ('transit-osm', 102, 'resource', 'Resource: OSM tagging for wheelchair routing', 15, 90, false,
  'A short list of OpenStreetMap tags that already describe lifts, ramps and kerbs, with examples of how routing engines use them.', 'geospatial', null),
 ('tele-clinical', 103, 'expert_wanted', 'Clinical safety: what can a nurse triage remotely?', 9, 130, false,
  'We want a nurse to triage by video with blood pressure and oxygen saturation. Which presentations are safe to triage this way, and which must always be sent to a clinic?', 'health', '{health,legal}'),
 ('tele-power', 103, 'discussion', 'Power budget for a solar kiosk', 10, 85, false,
  'A tablet, a cuff, an oximeter and a router in a hot, dusty room. I think 60 W peak and 150 Wh a day is enough with a small panel. Sanity check welcome.', 'hardware', null),
 ('passport-privacy', 104, 'critique_request', 'Critique: who owns the record, and what happens on revocation?', 26, 60, false,
  'The person should own their skills record and choose what to share. Attestations can be revoked by the organisation that made them. What privacy and legal problems do you see?', 'domain', '{legal,design}'),
 ('passport-trust', 104, 'question', 'Who should be allowed to attest to someone''s skills?', 26, 45, false,
  'Anyone can claim anything. Which organisations or people should be trusted to attest, and how do we avoid excluding people who have no organisation behind them?', 'domain', null),
 ('housing-structural', 105, 'expert_wanted', 'Structural review: raised plinth detail for clay soils', 5, 75, false,
  'Our draft uses a 60 cm raised plinth in reinforced masonry. We need a structural engineer to check the detail for flood load on soft clay before we publish it.', 'architecture', '{architecture}'),
 ('housing-langs', 105, 'discussion', 'Which languages should the kit launch in?', 5, 50, false,
  'Delta regions speak many languages. We can afford two at launch. How do we choose, and how do we keep illustrations language-free?', 'architecture', null),
 ('grant-evidence', 106, 'discussion', 'No invented facts: every claim links to evidence', 8, 300, false,
  'The copilot may draft text, but every factual claim must link to a document the organisation uploaded. How do we enforce that, and what do we show when evidence is missing?', 'funding', null),
 ('grant-update', 106, 'update', 'A small-grants fund is sponsoring the first release', 8, 160, false,
  'Good news: a regional small-grants fund will cover hosting and one part-time developer for six months. Milestones are on the Build tab.', 'funding', null),
 ('garden-retro', 107, 'retro', 'Retro: first term of garden lessons', 20, 200, false,
  'What worked: seasonal plans with a one-page materials list. What did not: lessons that assumed good weather. What we would do differently: ship a wet-day version of every plan. 14 classrooms used it.', 'domain', null),
 ('garden-nospace', 107, 'question', 'What if a school has no outdoor space?', 20, 150, false,
  'Several teachers asked for a version for windowsills and balconies. Is that a different curriculum or an adaptation?', 'domain', null),
 ('noise-privacy', 108, 'question', 'How do we aggregate complaints without identifying reporters?', 15, 120, false,
  'A map of complaints can reveal who complained if there are only a few per street. How do we aggregate safely?', 'geospatial', null),
 ('shift-ux', 109, 'discussion', 'Simplest possible shift swap flow', 2, 60, false,
  'A volunteer cannot make Thursday. What is the fewest taps for them to offer the shift, and for someone else to take it?', 'project-mgmt', null),
 ('rain-data', 110, 'discussion', 'Which rainfall dataset should we start with?', 23, 160, false,
  'We need long daily records at fine resolution, free to use. I am leaning on a gridded reanalysis dataset, but it smooths extremes. Thoughts?', 'domain', null),
 ('rain-resource', 110, 'resource', 'Resource: tank sizing rules of thumb', 23, 100, false,
  'Three published methods for sizing rainwater tanks with their assumptions, so we can compare our planner against them.', 'domain', null),
 ('radio-lang', 111, 'discussion', 'Alert templates in local languages', 26, 50, false,
  'Flood warnings must be short, actionable and in the language people actually speak. How do we make templates stations can fill in safely?', 'domain', null),
 ('election-pause', 112, 'discussion', 'Why we paused, and what would restart it', 13, 300, false,
  'We paused because we could not find a neutral reviewer for the explainers. If you can review for neutrality, this idea restarts.', 'writing-comms', null),
 ('tide-retro', 7, 'retro', 'Retro: shipping the tide table API', 2, 900, false,
  'Shipped in six weeks with three part-time contributors. Biggest win: a legal reply early on saved us from republishing restricted data. Biggest miss: we under-documented the data sources.', 'project-mgmt', null),
 ('pantry-retro', 15, 'retro', 'Retro: open pantry map after six months', 1, 1500, false,
  'Pantries update stock from their phones in under a minute. Volunteers asked for opening hours, which we had not planned. Translation of the interface into two languages doubled usage.', 'software', null),
 ('fire-routes', 13, 'critique_request', 'Critique: evacuation route map for slow-moving residents', 2, 160, false,
  'Our routes assume a car. What changes for people on foot, in wheelchairs, or without a vehicle? What spatial constraints are we missing?', 'project-mgmt', '{architecture,geospatial}'),
 ('budget-viz', 23, 'question', 'Best way to chart a budget that changes by year?', 3, 140, false,
  'A city budget has 400 line items. Treemaps are unreadable. What would you use to let a resident compare this year with last?', 'software', null);

insert into public.threads (id, project_id, author_id, type, title, pinned, created_at, updated_at, last_post_at)
select pg_temp.k('thread', t.tkey), pg_temp.pj(t.proj), pg_temp.u(t.author), t.type, t.title, t.pinned,
       pg_temp.ago(t.age_h), pg_temp.ago(t.age_h), pg_temp.ago(t.age_h)
from seed_threads t
on conflict (id) do nothing;

insert into public.thread_wanted_disciplines (thread_id, discipline_id)
select pg_temp.k('thread', t.tkey), pg_temp.dz(w)
from seed_threads t, unnest(t.wanted) w
where t.wanted is not null
on conflict do nothing;

insert into public.posts (id, thread_id, project_id, author_id, is_op, kind, lens_discipline_id, body, created_at)
select pg_temp.k('post', 'OP:' || t.tkey), pg_temp.k('thread', t.tkey), pg_temp.pj(t.proj),
       pg_temp.u(t.author), true, 'discussion', pg_temp.dz(t.op_lens), t.op_body, pg_temp.ago(t.age_h)
from seed_threads t
where not exists (select 1 from public.posts x where x.id = pg_temp.k('post', 'OP:' || t.tkey))
on conflict (id) do nothing;

create temp table if not exists seed_posts (
  pkey text, tkey text, parent text, author int, lens text, kind text, body text, age_h numeric, structured jsonb
);
truncate seed_posts;
insert into seed_posts values
 -- forest-sources
 ('fs1','forest-sources',null,15,'geospatial','answer','Start with Sentinel-2 Level-2A surface reflectance. It is free, refreshed every five days, and already atmospherically corrected. Compute NDVI per 10 m pixel and aggregate to neighbourhood polygons. Keep the raw tiles so we can recompute when the method improves.', 112, '{"confidence":"high","effort":"2 weeks"}'),
 ('fs2','forest-sources','fs1',14,'data-ml','discussion','Watch out for clouds: a naive monthly mean will drop in cloudy seasons and look like deforestation. Use the scene classification band to mask clouds and report a coverage percentage next to every value.', 100, '{}'),
 ('fs3','forest-sources','fs1',1,'software','discussion','Good catch. I will store the coverage fraction alongside the index and grey out cells under 50 percent coverage.', 96, '{}'),
 ('fs4','forest-sources',null,23,'domain','resource','Ground truth matters. Three open datasets of tree cover from forest inventories that we can validate against, with notes on their coverage and age.', 90, '{"kind_of_resource":"dataset list","url":"https://example.org/forest-validation"}'),
 -- forest-field
 ('ff1','forest-field',null,6,'design','critique','The canopy slider asks people to guess a percentage, which is hard. Show four photos (sparse to dense) and let them pick the closest. Put the photo button first, in the thumb zone, and make it large enough to hit with gloves.', 64, '{"strengths":["Short form"],"concerns":["Percent slider is hard to judge","Small tap targets"],"suggestions":["Reference photos instead of a slider"]}'),
 ('ff2','forest-field',null,12,'accessibility','critique','Contrast fails in bright sunlight; use the highest contrast option by default. Add visible labels (not placeholder text) and make sure the photo button has an accessible name. A voice note option helps people who cannot type comfortably outdoors.', 58, '{"concerns":["Low contrast outdoors","Placeholder-only labels"],"next_steps":["Run a contrast check in direct sun"]}'),
 ('ff3','forest-field','ff1',1,'software','discussion','Reference photos are a great idea. Do you have a set we could reuse, or should we ask the field volunteers to shoot them?', 52, '{}'),
 ('ff4','forest-field','ff1',6,'design','discussion','I can sketch the four-photo picker this week and share it for another round.', 48, '{}'),
 -- forest-licence
 ('fl1','forest-licence',null,4,'legal','suggestion','CC BY 4.0 is fine for the dataset. Two edge cases: observations that volunteers upload with faces or number plates in photos (consent), and any third-party imagery you derive from, which keeps its own licence. State both in the terms.', 56, '{"jurisdiction":"EU / general","risk_level":"low","advice_given":false}'),
 ('fl2','forest-licence','fl1',2,'project-mgmt','discussion','Thanks Meera. I will add a photo consent line to the upload form and a licence note for derived layers.', 50, '{}'),
 ('fl3','forest-licence',null,1,'software','discussion','No objections from me. MIT keeps contributions simple.', 55, '{}'),
 -- dogs-offline
 ('do1','dogs-offline',null,21,'software','suggestion','Model every action as an event with a client-generated UUID, store events locally, and sync by uploading unsent events. The server ignores duplicate ids, so retries are safe. A local SQLite or IndexedDB queue is enough.', 74, '{"effort":"1 week"}'),
 ('do2','dogs-offline','do1',18,'software','discussion','On the server, one idempotent endpoint that accepts a batch of events keeps it simple. Add a per-device sequence number so you can spot gaps.', 70, '{}'),
 -- dogs-vet
 ('dv1','dogs-vet',null,25,'health','answer','I am a human clinician, not a vet, so treat this as a framework rather than veterinary advice. The minimum is: location, a photo, whether the animal can stand and walk, any visible bleeding, and whether it is breathing normally. A short list of tick-box signs beats free text.', 48, '{"confidence":"medium","applies_to":"triage framework","advice_given":true}'),
 ('dv2','dogs-vet','dv1',2,'project-mgmt','discussion','This is exactly the sort of list we needed. We will check it with a local vet before launch.', 44, '{}'),
 -- evict-legal
 ('el1','evict-legal',null,17,'legal','answer','Legal information (here is what the law says and the usual steps) is generally safe. Legal advice (here is what you should do in your case) is where regulators step in. Keep the bot on information, never file or send anything, and show the jurisdiction on every answer. Deadlines are the dangerous bit: a wrong date can cost someone their home, so link to the official source for deadlines instead of computing them.', 92, '{"jurisdiction":"Spain (general principles)","risk_level":"high","advice_given":true,"next_steps":["Link official deadline sources","Add a find-a-lawyer link"]}'),
 ('el2','evict-legal','el1',4,'legal','discussion','Agree with Rosa. Also data protection: people will type very personal details. Store as little as possible, show what you keep, and let them delete it. A document drafted for someone else is personal data about them.', 86, '{"jurisdiction":"EU (GDPR)","risk_level":"medium"}'),
 ('el3','evict-legal','el1',1,'software','discussion','We will keep sessions ephemeral by default and only store a draft if the person asks. Thank you both.', 80, '{}'),
 -- evict-decision
 ('ed1','evict-decision',null,17,'legal','discussion','Supportive of this decision. Add one line on every draft: "This is general information, not legal advice. Contact a local tenants union or lawyer for your case."', 36, '{"advice_given":false}'),
 -- evict-ux
 ('eu1','evict-ux',null,19,'research','critique','Three questions is fine if the first screen first says what the tool will and will not do. People in distress skim; lead with "You are not alone, here is what happens next". Test with real tenants before you build anything more.', 26, '{"concerns":["Tone","Too many options"],"suggestions":["Lead with reassurance","Test with tenants"]}'),
 ('eu2','evict-ux',null,6,'design','suggestion','Put the one thing they must do first (check the deadline on the notice) above everything else, in a big card. Hide secondary options behind "More help".', 22, '{}'),
 -- fridge-safety
 ('fs_a','fridge-safety',null,25,'health','answer','Cooked and chilled food are the risky categories. Ask donors to record the time it left their kitchen and the fridge temperature, and refuse anything past its use-by date or with damaged packaging. Whole fruit, vegetables and sealed dry goods are the low-risk starting point.', 140, '{"confidence":"medium","advice_given":true}'),
 ('fs_b','fridge-safety',null,17,'legal','answer','Most places have a donor protection law or at least a good-faith defence, but it varies. Check your local rules, and make the terms clear: the donor is responsible for safe food, the fridge steward for removing anything out of date. I can help draft a one-page donor agreement.', 135, '{"jurisdiction":"varies by country","risk_level":"medium","advice_given":true}'),
 ('fs_c','fridge-safety','fs_a',16,'community','discussion','We will start with produce and bread only and add cooked food once we have a steward trained in food hygiene.', 128, '{}'),
 -- fridge-sms
 ('sms1','fridge-sms',null,7,'software','suggestion','Agree. A text with a short code ("claim 4F") needs no install and works on any phone. Use one number per city and keep messages under 160 characters.', 112, '{}'),
 ('sms2','fridge-sms',null,26,'domain','discussion','From logistics: the bottleneck is almost never information, it is a person at the right place at closing time. Keep the board and give every shop a named backup volunteer.', 105, '{}'),
 ('sms3','fridge-sms','sms1',21,'software','discussion','If we ever need an app, a lightweight web app that opens from a link in the SMS beats an app store install.', 98, '{}'),
 -- fridge-decision
 ('fd1','fridge-decision',null,16,'community','discussion','Seconded. Jamal will recruit the first ten volunteers from the Saturday market.', 95, '{}'),
 -- fridge-update
 ('fu1','fridge-update',null,22,'project-mgmt','discussion','Great progress. Missed handoffs are normal in week three. Backup contacts are the right fix.', 20, '{}'),
 -- transit-schema
 ('ts1','transit-schema',null,15,'geospatial','suggestion','Model step-free as a graph property, not a station label: each link gets a width, a gradient, a surface and an obstacle list. Stations are just collections of links.', 190, '{}'),
 ('ts2','transit-schema',null,5,'architecture','discussion','Building codes give thresholds you can reuse: maximum ramp gradient, minimum door width, turning circle. I can list the standard values for a few countries so the schema uses real numbers.', 180, '{"applies_to":"building code references","advice_given":false}'),
 ('ts3','transit-schema','ts1',12,'accessibility','discussion','Yes. And add "last verified" on every lift record. A lift that worked six months ago tells you nothing today.', 170, '{}'),
 ('ts4','transit-schema',null,19,'research','discussion','We should interview ten riders before fixing the fields. What operators think matters and what riders need can differ a lot.', 160, '{}'),
 -- transit-osm
 ('to1','transit-osm',null,12,'accessibility','discussion','Useful. Add the tags for tactile paving and audible signals as well; blind and low-vision riders rely on those.', 80, '{}'),
 -- tele-clinical
 ('tc1','tele-clinical',null,25,'health','answer','Remote triage can sort most stable, low-risk presentations, but some must always go to a clinic: chest pain, difficulty breathing, signs of stroke, severe bleeding, and anything in a very young child with fever. Build a "stop and send" rule into the kiosk so the nurse is not the only safety net. Calibrate every device and document the limits of the readings.', 120, '{"confidence":"medium","risk_level":"high","advice_given":true}'),
 ('tc2','tele-clinical',null,4,'legal','answer','Data protection and consent are the legal centre of this. Health data is special-category data in most places: get explicit consent in the person''s language, keep recordings off by default, and decide who the data controller is (the clinic, not the kiosk vendor).', 112, '{"jurisdiction":"EU / general","risk_level":"high","advice_given":true}'),
 ('tc3','tele-clinical','tc1',9,'health','discussion','Thank you. I will add the stop-and-send list to the requirements and ask the clinic partner to review it.', 105, '{}'),
 -- tele-power
 ('tp1','tele-power',null,3,'software','discussion','Add a battery-health display and an automatic safe shutdown. Dead batteries are the number one reason field kiosks go offline.', 80, '{}'),
 ('tp2','tele-power',null,27,'architecture','suggestion','Think about the enclosure: ventilated, dust-filtered, and shaded. Heat will shorten the battery and the tablet more than the load will.', 76, '{"advice_given":false}'),
 -- passport-privacy
 ('pp1','passport-privacy',null,4,'legal','critique','The person must be able to withdraw consent and have the record erased. Revocation by an issuer should flag rather than delete, so someone is not silently left without proof. Think about who the controller is, and be careful with data about refugees, which is high-risk.', 56, '{"jurisdiction":"EU / general","risk_level":"high","concerns":["Erasure vs revocation","Controller"],"advice_given":true}'),
 ('pp2','passport-privacy',null,6,'design','suggestion','Make sharing explicit: a clear screen showing exactly what a recipient will see, with a one-tap way to revoke access. Test it with people who do not read the local language fluently.', 50, '{}'),
 -- passport-trust
 ('pt1','passport-trust',null,16,'community','answer','Start with organisations people already trust: language schools, NGOs and community centres. Add peer attestations for people without an organisation, clearly labelled as peer, not institutional.', 40, '{}'),
 ('pt2','passport-trust',null,22,'project-mgmt','discussion','A small steering group that approves attesting organisations in the first year, then publish the criteria. Keep it transparent.', 36, '{}'),
 -- housing-structural
 ('hs1','housing-structural',null,27,'architecture','answer','The detail is reasonable in principle but I would not publish it without a site check. On soft clay you need to consider differential settlement and uplift. Make the plinth continuous, tie it to the walls with reinforcement, and give a clear limit on flood depth for which the detail applies. This is peer input, not a design certificate; local engineer sign-off is required for a real building.', 68, '{"applies_to":"raised plinth detail","risk_level":"medium","advice_given":true,"next_steps":["State depth limit","Add reinforcement tie detail"]}'),
 ('hs2','housing-structural',null,23,'domain','discussion','Local flood levels have risen higher than the historical record in several places. Use the highest flood mark from the last twenty years plus a margin, not the average.', 62, '{}'),
 ('hs3','housing-structural','hs1',5,'architecture','discussion','Very helpful. I will add the depth limit to the first page and a warning box about engineer sign-off.', 55, '{}'),
 -- housing-langs
 ('hl1','housing-langs',null,11,'translation','suggestion','Start with the two languages with the largest builder communities, and keep all text in separate files so more can be added. Use pictograms for materials and steps so the drawings do not need translating.', 46, '{}'),
 ('hl2','housing-langs',null,13,'writing-comms','discussion','Plain language first, translation second. If the English is simple, translation is cheaper and better.', 42, '{}'),
 -- grant-evidence
 ('ge1','grant-evidence',null,14,'data-ml','suggestion','Make evidence a required field in the data model: a claim without an evidence link is stored as a draft and cannot be exported. For generated text, show the sources next to each sentence and let the user remove anything unsupported.', 290, '{}'),
 ('ge2','grant-evidence',null,24,'funding','discussion','Funders do check numbers. Link every budget line to a quote or a past invoice, and keep a change log so a reviewer can see what was edited.', 280, '{"advice_given":false}'),
 ('ge3','grant-evidence',null,13,'writing-comms','discussion','Add a readability check as well. Short, plain sentences score better with tired reviewers.', 270, '{}'),
 -- grant-update
 ('gu1','grant-update',null,24,'funding','discussion','Congratulations. Remember to ask the fund about reporting requirements early; they shape what you need to track.', 150, '{}'),
 -- garden-retro
 ('gr1','garden-retro',null,13,'writing-comms','discussion','The wet-day plans would make a strong short case study. Happy to help write it up.', 190, '{}'),
 ('gr2','garden-retro',null,2,'project-mgmt','discussion','Great honest retro. A shipped project with a documented miss is far more useful to the next team.', 185, '{}'),
 ('gr3','garden-retro','gr2',20,'domain','discussion','Thanks. We are collecting wet-day variants from teachers this term.', 180, '{}'),
 -- garden-nospace
 ('gn1','garden-nospace',null,23,'domain','answer','It is an adaptation. Use containers, window boxes and fast crops like cress and radish. Keep the learning goals (germination, light, measurement) the same and swap the materials list.', 140, '{"confidence":"high"}'),
 -- noise-privacy
 ('np1','noise-privacy',null,4,'legal','answer','Treat location plus time as personal data if a person can be identified. Publish only aggregates above a minimum count per area and period, and never publish the exact address. The council should be told how reports are handled before they are collected.', 110, '{"jurisdiction":"EU / general","risk_level":"medium","advice_given":true}'),
 ('np2','noise-privacy',null,14,'data-ml','suggestion','Use grid cells large enough that each holds at least five reports, and suppress smaller cells. Add noise only if you publish live counts. Document the rule so it can be audited.', 104, '{}'),
 -- shift-ux
 ('sw1','shift-ux',null,6,'design','suggestion','One screen with the shift and two buttons: "I can''t make it" and "I''ll take it". The swap happens on confirmation by text. No accounts for the first version.', 52, '{}'),
 ('sw2','shift-ux','sw1',7,'software','discussion','Magic links in the SMS would let us skip passwords altogether. I can prototype this in a day.', 48, '{}'),
 -- rain-data
 ('rd1','rain-data',null,14,'data-ml','suggestion','Use station data where it exists, and the gridded set as fallback with a clear confidence label. Extremes matter for tank sizing so show the 5th percentile dry spell, not just the mean.', 150, '{}'),
 ('rd2','rain-data',null,15,'geospatial','discussion','Many weather agencies publish free daily data. Try the national agency first and fall back to the reanalysis grid.', 142, '{}'),
 -- rain-resource
 ('rr1','rain-resource',null,14,'data-ml','discussion','Thanks, this is a handy set. We could show our planner next to each rule of thumb for a sanity comparison.', 92, '{}'),
 -- radio-lang
 ('rl1','radio-lang',null,11,'translation','suggestion','Write the template in plain language first, then translate each variable part separately (place, time, action). Have a native speaker review each translated template once, and keep a glossary for hazard words.', 44, '{}'),
 ('rl2','radio-lang',null,10,'hardware','discussion','Small stations often have only a laptop and a mixer. The tool should output audio text and an SMS block with no extra hardware.', 40, '{}'),
 -- election-pause
 ('ep1','election-pause',null,19,'research','discussion','I can recruit two political-science students to review for neutrality. Is a signed-off checklist enough?', 250, '{}'),
 -- tide-retro
 ('tr1','tide-retro',null,18,'software','discussion','The data-source docs are the first thing a new maintainer needs. Worth adding to the shipped checklist.', 880, '{}'),
 ('tr2','tide-retro',null,4,'legal','discussion','Glad the licence check helped. Always record the licence of every upstream source in the repo.', 870, '{"advice_given":false}'),
 -- pantry-retro
 ('pr1','pantry-retro',null,16,'community','discussion','Pantry managers loved the one-minute update. The translation work made the difference for newer residents.', 1400, '{}'),
 ('pr2','pantry-retro',null,11,'translation','discussion','Happy to help with the next languages. A glossary of food terms would help a lot.', 1380, '{}'),
 -- fire-routes
 ('fr1','fire-routes',null,5,'architecture','critique','Evacuation on foot depends on slope, surface and distance. Use a conservative walking speed for slow movers and mark routes that cross steps or unpaved ground. Assembly points should be reachable without crossing the hazard.', 150, '{"concerns":["Car assumption","Slope and surface not modelled"],"advice_given":true}'),
 ('fr2','fire-routes',null,15,'geospatial','suggestion','Add a pedestrian network layer from OpenStreetMap and weigh edges by slope. A least-cost path with these weights is easy to compute and explain.', 142, '{}'),
 -- budget-viz
 ('bv1','budget-viz',null,14,'data-ml','answer','Use a slope chart or a bar chart of change per category, sorted by size. For 400 items group into around ten categories and let people drill down. Always show the absolute and the percentage change.', 130, '{"confidence":"high"}'),
 ('bv2','budget-viz','bv1',3,'software','discussion','The drill-down is easy with a tree structure. I will try it with last year''s CSV.', 124, '{}');

-- level 1: replies to the OP / top-level
insert into public.posts (id, thread_id, project_id, author_id, parent_id, is_op, kind, lens_discipline_id, body, structured, created_at)
select pg_temp.k('post', p.pkey), pg_temp.k('thread', p.tkey), pg_temp.pj(t.proj), pg_temp.u(p.author),
       null, false, p.kind, pg_temp.dz(p.lens), p.body, coalesce(p.structured, '{}'), pg_temp.ago(p.age_h)
from seed_posts p join seed_threads t on t.tkey = p.tkey
where p.parent is null
  and not exists (select 1 from public.posts x where x.id = pg_temp.k('post', p.pkey))
order by p.age_h desc
on conflict (id) do nothing;

-- level 2: nested replies (parent must already exist)
insert into public.posts (id, thread_id, project_id, author_id, parent_id, is_op, kind, lens_discipline_id, body, structured, created_at)
select pg_temp.k('post', p.pkey), pg_temp.k('thread', p.tkey), pg_temp.pj(t.proj), pg_temp.u(p.author),
       pg_temp.k('post', p.parent), false, p.kind, pg_temp.dz(p.lens), p.body, coalesce(p.structured, '{}'), pg_temp.ago(p.age_h)
from seed_posts p join seed_threads t on t.tkey = p.tkey
where p.parent is not null
  and not exists (select 1 from public.posts x where x.id = pg_temp.k('post', p.pkey))
order by p.age_h desc
on conflict (id) do nothing;

-- Every visible idea gets at least one real thread (a kickoff by its proposer).
insert into public.threads (id, project_id, author_id, type, title, created_at, updated_at, last_post_at)
select pg_temp.k('thread', 'kickoff:' || p.id), p.id, p.proposer_id, 'discussion',
       'Kickoff: what would help this idea most?', p.created_at + interval '1 hour',
       p.created_at + interval '1 hour', p.created_at + interval '1 hour'
from public.projects p
where p.hidden_at is null and p.proposer_id is not null
  and not exists (select 1 from public.threads t where t.project_id = p.id and not t.is_legacy)
on conflict (id) do nothing;

insert into public.posts (id, thread_id, project_id, author_id, is_op, kind, lens_discipline_id, body, created_at)
select pg_temp.k('post', 'OP:kickoff:' || p.id), pg_temp.k('thread', 'kickoff:' || p.id), p.id, p.proposer_id,
       true, 'discussion', null,
       'Opening this thread to gather first reactions. In short: ' || p.summary ||
       E'\n\nWhat would help most right now: a different angle on the problem, a risk we have not seen, or someone who has done this before? Tell us which lens you are speaking from.',
       p.created_at + interval '1 hour'
from public.projects p
where p.hidden_at is null and p.proposer_id is not null
  and exists (select 1 from public.threads t where t.id = pg_temp.k('thread', 'kickoff:' || p.id))
  and not exists (select 1 from public.posts x where x.id = pg_temp.k('post', 'OP:kickoff:' || p.id))
on conflict (id) do nothing;

-- A post held for moderation: brand-new account (trust 0) with >2 links is auto-held.
insert into public.posts (id, thread_id, project_id, author_id, is_op, kind, body, created_at)
select pg_temp.k('post', 'held-casey'), pg_temp.k('thread', 'fridge-sms'), pg_temp.pj(101), pg_temp.u(28), false, 'discussion',
       'Great idea! See https://example.invalid/a and https://example.invalid/b and https://example.invalid/c for cheap deals.',
       now() - interval '30 minutes'
where not exists (select 1 from public.posts x where x.id = pg_temp.k('post', 'held-casey'))
on conflict (id) do nothing;
insert into public.flags (id, item_type, item_id, user_id, reason, category, status, created_at)
values (pg_temp.k('flag', 'held-casey'), 'post', pg_temp.k('post', 'held-casey'), pg_temp.u(16),
        'Looks like promotional links', 'spam', 'open', now() - interval '20 minutes')
on conflict do nothing;

-- A muted member (sanction) with a reason moderators can see.
insert into public.user_sanctions (id, user_id, kind, reason, starts_at, ends_at, created_by)
values (pg_temp.k('sanction', 'petepromo'), pg_temp.u(29), 'mute',
        'Repeated promotional posts. Muted for a week; they can still read.',
        now() - interval '1 day', now() + interval '6 days', pg_temp.u(2))
on conflict (id) do nothing;

-- Accepted answers, resolved questions
update public.threads t set
  accepted_post_id = pg_temp.k('post', v.pkey),
  resolved_at = pg_temp.ago(v.age_h), resolved_by = t.author_id
from (values
  ('forest-sources','fs1',100), ('evict-legal','el1',80), ('fridge-safety','fs_a',120),
  ('dogs-vet','dv1',44), ('tele-clinical','tc1',100), ('housing-structural','hs1',54),
  ('noise-privacy','np1',100), ('budget-viz','bv1',120), ('garden-nospace','gn1',130),
  ('passport-trust','pt1',34)
) as v(tkey, pkey, age_h)
where t.id = pg_temp.k('thread', v.tkey) and t.accepted_post_id is null;

-- Thread ordering: last activity = newest visible post
update public.threads t set last_post_at = greatest(t.created_at, coalesce(x.m, t.created_at))
from (select thread_id, max(created_at) m from public.posts where hidden_at is null group by thread_id) x
where x.thread_id = t.id and t.id in (select pg_temp.k('thread', tkey) from seed_threads);

-- Reactions: deterministic pseudo-random from the people who "read" each post.
insert into public.reactions (post_id, user_id, kind)
select p.id, pg_temp.u(n), (array['helpful','helpful','insightful','thanks','helpful','needs_evidence'])[1 + abs(hashtext(p.id::text || n)) % 6]
from public.posts p
cross join generate_series(2, 27) n
where not p.is_op and p.hidden_at is null and p.author_id is distinct from pg_temp.u(n)
  and abs(hashtext(p.id::text || ':' || n)) % 9 = 0
  and p.id in (select pg_temp.k('post', pkey) from seed_posts)
on conflict do nothing;

-- Follows: people follow ideas that match what they do
insert into public.project_follows (user_id, project_id)
select pg_temp.u(v.n), pg_temp.pj(v.p) from (values
  (1,101),(1,102),(1,2),(2,1),(2,101),(2,106),(3,1),(3,103),(4,12),(4,103),(4,104),(5,102),(5,105),(5,13),
  (6,12),(6,101),(6,109),(7,101),(7,102),(8,106),(8,101),(9,103),(10,103),(10,111),(11,105),(11,111),(12,102),(12,12),
  (13,106),(13,112),(14,108),(14,110),(15,102),(15,13),(16,101),(16,109),(17,12),(17,104),(18,101),(18,2),
  (19,12),(19,102),(20,107),(20,110),(21,2),(21,101),(22,101),(22,106),(23,110),(23,1),(24,106),(25,103),(25,12),
  (26,111),(26,104),(27,105),(27,103),(28,101),(28,107)
) v(n, p) on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Needs board: claimable asks of varied size (30 minutes .. multi-week)
-- ---------------------------------------------------------------------------

create temp table if not exists seed_needs (
  nkey text, proj int, creator int, disc text, title text, descr text,
  hpw int, total int, weeks int, urgency text, slots int, remote boolean, skills text[], age_d numeric, thread text
);
truncate seed_needs;
insert into seed_needs values
 ('n-fridge-legal', 101, 16, 'legal', 'Review a one-page donor agreement', 'Read our draft donor agreement (one page) and tell us what is missing or risky. About 30 to 45 minutes. Peer input is fine.', null, 1, 1, 'high', 1, true, '{law-general,nonprofit-law}', 6, 'fridge-safety'),
 ('n-fridge-app', 101, 16, 'software', 'Build the SMS and shared board prototype', 'A small web app plus an SMS gateway: shops post leftovers, volunteers claim by text. Stack is flexible.', 5, 30, 6, 'normal', 2, true, '{fullstack,backend}', 14, 'fridge-sms'),
 ('n-fridge-i18n', 101, 16, 'translation', 'Translate the volunteer guide into Spanish', 'About 1,200 words in plain language. Glossary provided.', 2, 4, 2, 'low', 1, true, '{translation}', 10, null),
 ('n-transit-a11y', 102, 12, 'accessibility', 'Audit the prototype map with a screen reader', 'Test the prototype map with a screen reader and keyboard only and write up what blocks you. About 2 to 3 hours.', null, 3, 1, 'normal', 1, true, '{wcag-auditing,assistive-tech}', 12, 'transit-schema'),
 ('n-transit-gis', 102, 12, 'geospatial', 'Model step-free links in OpenStreetMap', 'Design a tagging scheme and an import script for step-free links.', 4, 16, 4, 'normal', 1, true, '{openstreetmap,gis}', 20, 'transit-osm'),
 ('n-tele-clin', 103, 9, 'health', 'Clinical review of the stop-and-send list', 'One clinician reads the stop-and-send triage list and marks anything wrong or missing. About an hour.', null, 1, 1, 'high', 1, true, '{clinical,public-health}', 8, 'tele-clinical'),
 ('n-tele-fw', 103, 9, 'hardware', 'Firmware for the vitals reader', 'Read a cuff and oximeter over Bluetooth, buffer readings offline, report battery state.', 6, 48, 8, 'normal', 1, true, '{embedded,iot,electronics}', 16, 'tele-power'),
 ('n-tele-pia', 103, 9, 'legal', 'Privacy impact assessment for health data', 'Walk through consent, controller and retention for a video consultation. A short written assessment.', 3, 9, 3, 'normal', 1, true, '{data-privacy-law,compliance}', 12, null),
 ('n-passport-ux', 104, 26, 'research', 'Interview five people about proving their skills', 'Short interviews (30 minutes) with people who have had to prove qualifications abroad. Interview guide provided.', 3, 15, 4, 'normal', 1, true, '{user-research,field-research}', 5, 'passport-trust'),
 ('n-housing-struct', 105, 5, 'architecture', 'Structural peer review of the plinth detail', 'Check the raised plinth drawing and give peer feedback. Around 4 to 5 hours. Not a design certificate.', null, 5, 1, 'normal', 1, true, '{structural-engineering}', 9, 'housing-structural'),
 ('n-housing-i18n', 105, 5, 'translation', 'Translate the kit into two delta-region languages', 'Translation and review of the illustrated kit.', 3, 20, 6, 'low', 2, true, '{translation,localisation}', 11, 'housing-langs'),
 ('n-grant-fe', 106, 8, 'software', 'Frontend developer for the grant workspace', 'Build the evidence-linked editor in Next.js. Part-time and paid from the sponsor fund.', 5, 50, 10, 'normal', 1, true, '{frontend,fullstack}', 30, 'grant-evidence'),
 ('n-grant-write', 106, 8, 'writing-comms', 'Write funder checklists in plain language', 'Turn three funder guidelines into checklists a small NGO can follow.', 3, 12, 4, 'low', 1, true, '{technical-writing,copywriting}', 28, null),
 ('n-evict-legal', 12, 1, 'legal', 'Check the plain-language rights summary for accuracy', 'One lawyer reads our rights summary (800 words) for accuracy in one jurisdiction. About an hour.', null, 1, 1, 'high', 1, true, '{housing-tenancy-law,law-general}', 4, 'evict-legal'),
 ('n-evict-design', 12, 1, 'design', 'Design a calm first screen for scared people', 'Sketch and test a first screen for someone who has just received a notice.', 3, 8, 2, 'normal', 1, true, '{ux-design,service-design}', 3, 'evict-ux'),
 ('n-dogs-app', 2, 2, 'software', 'Offline-first Android and iOS app', 'React Native app for logging feedings offline and syncing later.', 6, 48, 8, 'normal', 2, true, '{mobile}', 40, 'dogs-offline'),
 ('n-shift-fe', 109, 2, 'software', 'Build the swap board and SMS links', 'A tiny SvelteKit app with magic links by SMS.', 4, 16, 4, 'normal', 1, true, '{frontend,fullstack}', 18, 'shift-ux'),
 ('n-rain-viz', 110, 23, 'data-ml', 'Chart reliability of a tank size', 'Turn the rainfall model into a clear reliability chart. About 6 hours.', null, 6, 2, 'normal', 1, true, '{data-viz,statistics}', 15, 'rain-data'),
 ('n-radio-i18n', 111, 26, 'translation', 'Review alert templates in a local language', 'Native speaker review of 12 short alert templates. About an hour.', null, 1, 1, 'high', 1, true, '{translation,interpretation}', 3, 'radio-lang'),
 ('n-forest-design', 1, 1, 'design', 'Sketch the four-photo canopy picker', 'Low-fi sketch plus a quick usability test of the canopy picker with five volunteers.', 3, 6, 2, 'low', 1, true, '{ux-design,design-research}', 20, 'forest-field'),
 ('n-noise-law', 108, 15, 'legal', 'Review the aggregation rule for privacy', 'Check our minimum-count aggregation rule for a European context. About 45 minutes.', null, 1, 1, 'normal', 1, true, '{data-privacy-law}', 7, 'noise-privacy');

insert into public.project_needs (id, project_id, created_by, discipline_id, title, description, est_hours_week, est_hours_total,
                                  duration_weeks, urgency, slots, remote_ok, thread_id, expires_at, created_at, updated_at)
select pg_temp.k('need', n.nkey), pg_temp.pj(n.proj), pg_temp.u(n.creator), pg_temp.dz(n.disc), n.title, n.descr,
       n.hpw, n.total, n.weeks, n.urgency, n.slots, n.remote,
       case when n.thread is not null then pg_temp.k('thread', n.thread) end,
       now() + interval '45 days', pg_temp.ago(n.age_d * 24), pg_temp.ago(n.age_d * 24)
from seed_needs n
where not exists (select 1 from public.project_needs x where x.id = pg_temp.k('need', n.nkey))
on conflict (id) do nothing;

insert into public.need_skills (need_id, skill_id, is_required)
select pg_temp.k('need', n.nkey), s.id, true
from seed_needs n, unnest(n.skills) sk join public.skills s on s.slug = sk
on conflict do nothing;

-- Offers ("I can help"): some accepted, some pending
insert into public.offers (id, need_id, project_id, user_id, message, hours_per_week, status, created_at)
select pg_temp.k('offer', v.nkey || ':' || v.u), pg_temp.k('need', v.nkey), pg_temp.pj(n.proj), pg_temp.u(v.u),
       v.msg, v.hrs, 'pending', pg_temp.ago(v.age_d * 24)
from (values
  ('n-fridge-legal', 17, 'I can read the agreement this week. I am a housing lawyer, so this is peer input only, but I have seen donor agreements before.', 1, 5),
  ('n-fridge-app', 7, 'I can build the web board and wire up the SMS gateway. I have done this with Twilio before.', 5, 12),
  ('n-fridge-app', 21, 'Happy to take the mobile-friendly side and test on low-end phones.', 3, 8),
  ('n-tele-clin', 25, 'I can review the list within a week. Clinical peer input, not an endorsement of the kiosk.', 1, 6),
  ('n-tele-fw', 3, 'I have written Bluetooth firmware for medical sensors in the past. Can give about 3 hours a week.', 3, 9),
  ('n-tele-pia', 4, 'I can walk through the consent and controller questions and write a short assessment.', 3, 10),
  ('n-housing-struct', 27, 'I can do the review in two sessions. Chartered structural engineer; peer review only.', 3, 7),
  ('n-housing-i18n', 11, 'I can lead the Spanish and Catalan translation, and I know translators for other languages.', 3, 9),
  ('n-grant-fe', 18, 'I would like to take the editor. I can give five hours a week for the next ten weeks.', 5, 25),
  ('n-grant-fe', 7, 'Interested in the UI side if you need a second pair of hands.', 3, 20),
  ('n-evict-legal', 4, 'I can look at the rights summary from a data-protection angle, but I am not a tenancy lawyer.', 1, 2),
  ('n-dogs-app', 21, 'Offline-first mobile is my day job. I can build the logging and sync parts.', 5, 30),
  ('n-dogs-app', 18, 'I can build the sync endpoint and help with the queue.', 3, 22),
  ('n-shift-fe', 6, 'I am a design student and can build the board as a learning project with some guidance.', 4, 10),
  ('n-passport-ux', 19, 'I have run similar interviews. I can do five over three weeks.', 3, 4),
  ('n-forest-design', 6, 'I would love to sketch the picker. I am new to field tools but happy to learn.', 3, 15)
) as v(nkey, u, msg, hrs, age_d)
join seed_needs n on n.nkey = v.nkey
where not exists (select 1 from public.offers x where x.id = pg_temp.k('offer', v.nkey || ':' || v.u))
on conflict (id) do nothing;

-- Accept some offers as the project manager (respond_to_offer checks auth.uid())
do $$
declare r record;
begin
  for r in
    select o.id as oid, n.creator as mgr
    from public.offers o
    join seed_needs n on pg_temp.k('need', n.nkey) = o.need_id
    where o.status = 'pending'
      and (n.nkey, o.user_id) in (
        ('n-fridge-legal', pg_temp.u(17)), ('n-fridge-app', pg_temp.u(7)), ('n-tele-pia', pg_temp.u(4)),
        ('n-housing-struct', pg_temp.u(27)), ('n-housing-i18n', pg_temp.u(11)), ('n-grant-fe', pg_temp.u(18)),
        ('n-dogs-app', pg_temp.u(21)), ('n-passport-ux', pg_temp.u(19)))
  loop
    perform set_config('request.jwt.claim.sub', pg_temp.u(r.mgr)::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(r.mgr))::text, true);
    perform public.respond_to_offer(r.oid, true, 'Welcome aboard. Happy to have you.', null);
  end loop;
  -- one declined offer with a kind note
  select o.id into r from public.offers o where o.need_id = pg_temp.k('need', 'n-evict-legal') and o.status = 'pending' limit 1;
  if found then
    perform set_config('request.jwt.claim.sub', pg_temp.u(1)::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(1))::text, true);
    perform public.respond_to_offer(r.id, false, 'Thank you. We are looking for a tenancy specialist for this one, but we will tag you on the data-protection questions.', null);
  end if;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Direct team additions (people who agreed off-platform) and role labels
insert into public.team_members (project_id, user_id, role_label, discipline_id, added_by, joined_at)
select pg_temp.pj(v.p), pg_temp.u(v.n), v.label, pg_temp.dz(v.disc), pg_temp.u(v.mgr), pg_temp.ago(v.age_d * 24)
from (values
  (101, 22, 'Project manager', 'project-mgmt', 16, 18), (101, 4, 'Legal peer reviewer', 'legal', 16, 12),
  (101, 26, 'Logistics advisor', 'domain', 16, 15),
  (102, 15, 'GIS lead', 'geospatial', 12, 25), (102, 5, 'Built-environment advisor', 'architecture', 12, 22),
  (102, 19, 'Researcher', 'research', 12, 20), (102, 7, 'Frontend', 'software', 12, 18),
  (1, 15, 'GIS', 'geospatial', 1, 5), (1, 14, 'Data', 'data-ml', 1, 5),
  (106, 24, 'Finance advisor', 'funding', 8, 40), (106, 13, 'Writer', 'writing-comms', 8, 38),
  (107, 13, 'Writer', 'writing-comms', 20, 110), (107, 23, 'Science reviewer', 'domain', 20, 105),
  (110, 14, 'Data', 'data-ml', 23, 30), (110, 15, 'Rainfall maps', 'geospatial', 23, 28),
  (12, 17, 'Legal peer reviewer', 'legal', 1, 60), (12, 19, 'Researcher', 'research', 1, 28),
  (2, 21, 'Mobile', 'software', 2, 35), (103, 25, 'Clinical advisor', 'health', 9, 14)
) as v(p, n, label, disc, mgr, age_d)
on conflict (project_id, user_id) do nothing;

-- ---------------------------------------------------------------------------
-- Build layer: milestones, tasks, updates, endorsements
-- ---------------------------------------------------------------------------

insert into public.milestones (id, project_id, title, description, due_on, status, position, created_by, created_at)
select pg_temp.k('milestone', v.key), pg_temp.pj(v.p), v.title, v.descr, (current_date + v.due_days), v.status, v.pos, pg_temp.u(v.who), pg_temp.ago(v.age_d * 24)
from (values
  ('fridge-1', 101, 'Pilot with two shops', 'Two shops, three fridges, ten volunteers for four weeks.', -5, 'done', 1, 16, 21),
  ('fridge-2', 101, 'SMS and shared board live', 'Volunteers can claim by text and see the board.', 14, 'in_progress', 2, 16, 14),
  ('fridge-3', 101, 'Expand to a second neighbourhood', 'Repeat the pilot with a new set of shops.', 60, 'planned', 3, 16, 10),
  ('transit-1', 102, 'Data schema agreed', 'Step-free links, last-verified and obstacle fields.', -10, 'done', 1, 12, 28),
  ('transit-2', 102, 'Collect ten stations', 'Ten stations mapped by riders and operators.', 21, 'in_progress', 2, 12, 20),
  ('transit-3', 102, 'Open data release', 'Publish the dataset and map under an open licence.', 75, 'planned', 3, 12, 15),
  ('grant-1', 106, 'Evidence-linked editor MVP', 'Editor where every claim links to an uploaded document.', 40, 'in_progress', 1, 8, 25),
  ('grant-2', 106, 'Pilot with three NGOs', 'Real applications written with the copilot.', 90, 'planned', 2, 8, 20),
  ('garden-1', 107, 'First term of lessons', 'Autumn plans, materials lists, teacher guide.', -60, 'done', 1, 20, 115),
  ('garden-2', 107, 'Wet-day variants', 'A wet-day version of every plan.', -20, 'done', 2, 20, 70),
  ('rain-1', 110, 'Planner prototype', 'Roof area, rainfall, daily use to tank size.', -3, 'done', 1, 23, 30),
  ('rain-2', 110, 'Reliability chart', 'Show how often the tank would be empty.', 20, 'in_progress', 2, 23, 20),
  ('dogs-1', 2, 'Feeding point map', 'Public map of feeding points.', 30, 'in_progress', 1, 2, 30),
  ('forest-1', 1, 'First region index', 'Greenness index for one region with coverage.', -2, 'done', 1, 1, 25)
) as v(key, p, title, descr, due_days, status, pos, who, age_d)
on conflict (id) do nothing;

insert into public.tasks (id, project_id, milestone_id, title, description, status, assignee_id, due_on, discipline_id, position, created_by, created_at)
select pg_temp.k('task', v.key), pg_temp.pj(v.p), pg_temp.k('milestone', v.ms), v.title, v.descr, v.status,
       pg_temp.u(v.assignee), current_date + v.due_days, pg_temp.dz(v.disc), v.pos, pg_temp.u(v.who), pg_temp.ago(v.age_d * 24)
from (values
  ('t1', 101, 'fridge-2', 'Set up SMS gateway number', 'Buy a local number and wire a webhook.', 'done', 7, -2, 'software', 1, 16, 12),
  ('t2', 101, 'fridge-2', 'Shared board: list and claim', 'List leftovers and claim by short code.', 'in_progress', 7, 7, 'software', 2, 16, 10),
  ('t3', 101, 'fridge-2', 'Write donor agreement', 'One page, reviewed by Rosa.', 'review', 17, 3, 'legal', 3, 16, 9),
  ('t4', 101, 'fridge-3', 'Recruit ten volunteers', 'Saturday market stall.', 'todo', 16, 30, 'community', 4, 16, 5),
  ('t5', 102, 'transit-2', 'Map the first three stations', 'Use the data schema and a phone.', 'in_progress', 15, 10, 'geospatial', 1, 12, 14),
  ('t6', 102, 'transit-2', 'Rider interviews (5)', 'Short interviews with wheelchair users.', 'in_progress', 19, 12, 'research', 2, 12, 12),
  ('t7', 102, 'transit-1', 'Agree data fields', 'Fields for width, gradient, lift status.', 'done', 12, -12, 'accessibility', 3, 12, 28),
  ('t8', 106, 'grant-1', 'Evidence links data model', 'Claims, evidence, versions.', 'in_progress', 18, 14, 'software', 1, 8, 22),
  ('t9', 106, 'grant-1', 'Budget template', 'Reusable budget table with quotes.', 'todo', 24, 20, 'funding', 2, 8, 20),
  ('t10', 107, 'garden-2', 'Write wet-day lessons', 'Wet-day variants for terms 1 and 2.', 'done', 13, -22, 'writing-comms', 1, 20, 60),
  ('t11', 110, 'rain-2', 'Dry-spell calculation', 'Compute 5th percentile dry spells.', 'in_progress', 14, 6, 'data-ml', 1, 23, 12),
  ('t12', 2, 'dogs-1', 'Offline event queue', 'Local queue and idempotent sync.', 'in_progress', 21, 20, 'software', 1, 2, 18),
  ('t13', 1, 'forest-1', 'Cloud mask and coverage', 'Coverage fraction per cell.', 'done', 14, -4, 'data-ml', 1, 1, 22)
) as v(key, p, ms, title, descr, status, assignee, due_days, disc, pos, who, age_d)
on conflict (id) do nothing;

insert into public.project_updates (id, project_id, author_id, kind, title, body, milestone_id, created_at)
select pg_temp.k('update', v.key), pg_temp.pj(v.p), pg_temp.u(v.who), v.kind, v.title, v.body,
       case when v.ms is not null then pg_temp.k('milestone', v.ms) end, pg_temp.ago(v.age_h)
from (values
  ('u1', 101, 16, 'milestone', 'Pilot complete: 40 kg routed in four weeks', 'Two shops, three fridges and ten volunteers. One missed handoff, fixed with backup contacts. Next: the SMS board.', 'fridge-1', 120),
  ('u2', 101, 16, 'call_for_help', 'Looking for a legal peer reviewer', 'We have a draft donor agreement and want someone with legal knowledge to read it. About 30 minutes.', null, 60),
  ('u3', 102, 12, 'progress', 'Schema agreed, collecting the first stations', 'We agreed the step-free link model. Ingrid and Chloe are collecting the first three stations this week.', 'transit-1', 200),
  ('u4', 102, 15, 'progress', 'Two stations mapped', 'Both stations include lift status and last-verified dates. Photos coming next.', null, 48),
  ('u5', 106, 8, 'note', 'Sponsor secured', 'A small-grants fund will sponsor six months of development. Milestones are published.', null, 150),
  ('u6', 107, 20, 'release', 'Version 1: a full term of garden lessons', 'Lesson plans for autumn, with materials lists and a teacher guide. Used in 14 classrooms.', 'garden-1', 2000),
  ('u7', 107, 20, 'progress', 'Wet-day variants shipped', 'Every plan now has a wet-day version.', 'garden-2', 700),
  ('u8', 110, 23, 'progress', 'Planner prototype is live', 'Enter a roof area and a postcode to see how often a tank would run dry.', 'rain-1', 60),
  ('u9', 1, 1, 'progress', 'First region index published', 'A greenness index with coverage fractions for one region. Thank you to everyone who weighed in.', 'forest-1', 40),
  ('u10', 103, 9, 'call_for_help', 'Clinical reviewer wanted', 'We need a clinician to review the stop-and-send list before we go further.', null, 100)
) as v(key, p, who, kind, title, body, ms, age_h)
on conflict (id) do nothing;

-- Milestones marked done: set completion dates (done + completed_at come from the trigger as now())
update public.milestones set completed_at = pg_temp.ago(120) where id = pg_temp.k('milestone','fridge-1');
update public.milestones set completed_at = pg_temp.ago(230) where id = pg_temp.k('milestone','transit-1');
update public.milestones set completed_at = pg_temp.ago(1500) where id = pg_temp.k('milestone','garden-1');
update public.milestones set completed_at = pg_temp.ago(480) where id = pg_temp.k('milestone','garden-2');
update public.milestones set completed_at = pg_temp.ago(70) where id = pg_temp.k('milestone','rain-1');
update public.milestones set completed_at = pg_temp.ago(48) where id = pg_temp.k('milestone','forest-1');

-- Endorsements require shared history (a thread, team or offer)
-- Endorsers must be established accounts (trust >= 1: 0015 requires real posts, not just a profile). The final
-- recompute_all_trust_levels() below re-derives everyone's level from real activity.
update public.users set trust_level = 1
  where id in (pg_temp.u(1), pg_temp.u(2), pg_temp.u(5), pg_temp.u(9), pg_temp.u(16)) and trust_level < 1;
insert into public.endorsements (id, endorser_id, endorsee_id, discipline_id, project_id, note, created_at)
select pg_temp.k('endorse', v.a || ':' || v.b || ':' || v.d), pg_temp.u(v.a), pg_temp.u(v.b), pg_temp.dz(v.d), pg_temp.pj(v.p), v.note, pg_temp.ago(v.age_d * 24)
from (values
  (16, 17, 'legal', 101, 'Clear, kind and practical advice on the donor agreement.', 3),
  (1, 15, 'geospatial', 1, 'Pointed us at the right satellite source and explained cloud masking well.', 4),
  (2, 25, 'health', 2, 'Turned a vague worry into a checklist we could use.', 2),
  (1, 17, 'legal', 12, 'Drew the line between information and advice clearly.', 3),
  (9, 25, 'health', 103, 'Specific, careful and honest about limits.', 5),
  (9, 4, 'legal', 103, 'Explained data protection in plain words.', 5),
  (5, 27, 'architecture', 105, 'Careful review and honest about what peer input can and cannot do.', 6),
  (1, 6, 'design', 1, 'Practical picker idea in a day.', 6),
  (1, 12, 'accessibility', 1, 'Caught contrast issues outdoors that we would have missed.', 6),
  (1, 14, 'data-ml', 1, 'Saved us from a misleading monthly mean.', 5),
  (5, 23, 'domain', 105, 'Reminded us flood levels have moved higher than the record.', 6)
) as v(a, b, d, p, note, age_d)
on conflict (id) do nothing;

-- Notification preferences, a muted thread, bookmarks
insert into public.notification_prefs (user_id, type, in_app, email)
values (pg_temp.u(1), 'reply', true, false), (pg_temp.u(1), 'thread_match', true, true),
       (pg_temp.u(4), 'need_match', true, false), (pg_temp.u(16), 'offer_received', true, true)
on conflict do nothing;
update public.thread_follows set muted = true
  where user_id = pg_temp.u(2) and thread_id = pg_temp.k('thread', 'fridge-sms');
insert into public.bookmarks (user_id, item_type, item_id)
select pg_temp.u(v.n), v.t, pg_temp.k(v.t, v.key) from (values
  (4, 'thread', 'tele-clinical'), (6, 'thread', 'evict-ux'), (7, 'thread', 'fridge-sms'), (5, 'thread', 'ts2')
) as v(n, t, key)
where exists (select 1 from public.threads x where x.id = pg_temp.k(v.t, v.key))
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Finishing touches: realistic timestamps, trust ladder, hot threads
-- ---------------------------------------------------------------------------

insert into public.activity_log (id, project_id, actor_id, action, meta, created_at)
select pg_temp.k('activity', 'milestone_done:' || m.id), m.project_id, m.created_by, 'milestone_done',
       jsonb_build_object('milestone_id', m.id), coalesce(m.completed_at, m.created_at)
from public.milestones m where m.status = 'done'
on conflict (id) do nothing;

-- trigger-written activity rows were stamped "now"; move them to when the thing happened
update public.activity_log a set created_at = t.created_at
  from public.threads t where a.action = 'thread_created' and (a.meta ->> 'thread_id')::uuid = t.id;
update public.activity_log a set created_at = coalesce(t.resolved_at, t.created_at)
  from public.threads t where a.action = 'answer_accepted' and (a.meta ->> 'thread_id')::uuid = t.id;
update public.activity_log a set created_at = n.created_at
  from public.project_needs n where a.action = 'need_posted' and (a.meta ->> 'need_id')::uuid = n.id;
update public.activity_log a set created_at = u.created_at
  from public.project_updates u where a.action = 'update_posted' and (a.meta ->> 'update_id')::uuid = u.id;
update public.activity_log a set created_at = o.decided_at - interval '1 day' * (abs(hashtext(o.id::text)) % 3)
  from public.offers o where a.action = 'offer_accepted' and (a.meta ->> 'user_id')::uuid = o.user_id
   and a.project_id = o.project_id and o.status = 'accepted' and a.created_at > now() - interval '1 hour';
update public.offers set decided_at = created_at + interval '1 day' where status in ('accepted','declined');

-- notifications: stamp them when the cause happened, mark about a third as read
update public.notifications n set created_at = p.created_at, updated_at = p.created_at
  from public.posts p where n.post_id = p.id;
update public.notifications n set created_at = x.created_at, updated_at = x.created_at
  from public.project_needs x where n.need_id = x.id and n.post_id is null;
update public.notifications set created_at = now() - make_interval(hours => 1 + abs(hashtext(id::text)) % 96),
       updated_at = now() - make_interval(hours => abs(hashtext(id::text)) % 48)
  where post_id is null and need_id is null;
update public.notifications set read_at = updated_at + interval '3 hours'
  where abs(hashtext(id::text)) % 3 = 0 and updated_at < now() - interval '4 hours';

-- trust ladder (people with history become Trusted, new account stays New)
update public.users set post_count = greatest(post_count, 10), helpful_received_count = greatest(helpful_received_count, 5)
  where id in (pg_temp.u(1), pg_temp.u(2), pg_temp.u(4), pg_temp.u(15), pg_temp.u(16), pg_temp.u(17));
select public.recompute_all_trust_levels();
update public.users set is_moderator = true where id = pg_temp.u(2);

-- projects: stable directory order after all the side effects above
update public.projects set updated_at = greatest(created_at, now() - make_interval(hours => 1 + (right(id::text, 3)::int % 40)))
  where id in (select pg_temp.pj(n) from generate_series(101, 112) n);

select public.refresh_hot_threads();

select set_config('app.skip_activity_log', '', false);
select set_config('request.jwt.claim.sub', '', false);
