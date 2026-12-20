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