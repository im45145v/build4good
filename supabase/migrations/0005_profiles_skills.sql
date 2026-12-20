-- 0005 (proposed): member profiles, skills taxonomy, trust ladder, sanctions.
--
-- Part of the "community" layer (0005..0010). Apply in numeric order. Every
-- statement is written to be re-runnable (IF NOT EXISTS / OR REPLACE / DROP ...
-- IF EXISTS before CREATE), so a half-applied file can simply be re-run.
--
-- Conventions inherited from 0004 (see supabase/migrations/0004_hardening.sql):
--   * clients = anon / authenticated; they only get explicit column grants.
--   * SECURITY DEFINER functions pin search_path and REVOKE then GRANT execute.
--   * Triggers that must tell a direct client write from a trusted RPC are
--     SECURITY INVOKER and call public.is_client_write().
--   * Any new `create table public.x` is followed by
--     `alter table public.x enable row level security` (tests/migrations-rls.test.ts).

-- ---------------------------------------------------------------------------
-- 1. Small immutable validators (usable in CHECK constraints)
-- ---------------------------------------------------------------------------

-- links: [{"label": "...", "url": "https://..."}], at most 6 entries.
create or replace function public.links_ok(p_links jsonb)
returns boolean
language sql immutable
as $$
  select p_links is not null
     and jsonb_typeof(p_links) = 'array'
     and jsonb_array_length(p_links) <= 6
     and not exists (
       select 1 from jsonb_array_elements(p_links) e
       where jsonb_typeof(e) <> 'object'
          or coalesce(e->>'url', '') !~* '^https?://[^[:space:]]+$'
          or char_length(coalesce(e->>'url', '')) > 300
          or char_length(coalesce(e->>'label', '')) > 40
     );
$$;

-- text[] whose entries are all within an allowed set.
create or replace function public.text_array_subset(p_arr text[], p_allowed text[], p_max_items int)
returns boolean
language sql immutable
as $$
  select coalesce(cardinality(p_arr), 0) <= p_max_items
     and coalesce(p_arr, '{}'::text[]) <@ p_allowed;
$$;

-- ---------------------------------------------------------------------------
-- 2. users: profile extensions + reputation counters + trust level
-- ---------------------------------------------------------------------------

alter table public.users
  add column if not exists handle text,
  add column if not exists headline varchar(120),
  add column if not exists bio varchar(2000),
  add column if not exists location varchar(80),
  add column if not exists timezone text,
  add column if not exists links jsonb not null default '[]'::jsonb,
  add column if not exists availability text not null default 'limited',
  add column if not exists availability_hours_week smallint,
  add column if not exists looking_for text[] not null default '{}',
  add column if not exists is_discoverable boolean not null default true,
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists email_digest text not null default 'off',
  add column if not exists handle_changed_at timestamptz,
  -- moderation / trust (never client-writable)
  add column if not exists is_moderator boolean not null default false,
  add column if not exists trust_level smallint not null default 0,
  -- denormalised reputation counters (trigger-maintained, never client-writable)
  add column if not exists post_count int not null default 0,
  add column if not exists helpful_received_count int not null default 0,
  add column if not exists accepted_answer_count int not null default 0,
  add column if not exists contribution_count int not null default 0,
  add column if not exists skill_labels text not null default '';

-- Backfill handles. Source is the GitHub username or display name only; the
-- email local-part is deliberately NOT used (it would leak the email prefix).
create or replace function public.gen_handle(p_base text, p_id uuid)
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  v_base text := lower(regexp_replace(coalesce(p_base, ''), '[^a-zA-Z0-9_-]+', '', 'g'));
  v_try text;
  v_n int := 0;
  v_reserved text[] := array['admin','administrator','root','system','support','help','moderator',
    'mod','staff','official','null','undefined','api','me','you','anonymous','build4good','b4g',
    'settings','login','logout','signup','new','edit','search','feed','people','projects','needs'];
begin
  v_base := left(regexp_replace(v_base, '^[-_]+', ''), 24);
  if char_length(v_base) < 3 then
    v_base := 'member';
  end if;
  v_try := v_base;
  loop
    exit when not (v_try = any (v_reserved))
          and not exists (select 1 from public.users u where u.handle = v_try);
    v_n := v_n + 1;
    v_try := left(v_base, 24) || '-' || substr(md5(p_id::text || v_n::text), 1, 4);
  end loop;
  return v_try;
end;
$$;
revoke execute on function public.gen_handle(text, uuid) from public, anon, authenticated;

do $$
declare r record;
begin
  for r in select id, github_username, name from public.users where handle is null order by created_at, id loop
    update public.users
      set handle = public.gen_handle(coalesce(r.github_username, r.name), r.id)
      where id = r.id;
  end loop;
end $$;

alter table public.users alter column handle set not null;

alter table public.users
  drop constraint if exists users_handle_format,
  drop constraint if exists users_availability_ok,
  drop constraint if exists users_hours_ok,
  drop constraint if exists users_links_ok,
  drop constraint if exists users_looking_for_ok,
  drop constraint if exists users_digest_ok,
  drop constraint if exists users_trust_ok,
  drop constraint if exists users_timezone_len,
  add constraint users_handle_format check (handle ~ '^[a-z0-9][a-z0-9_-]{2,29}$'),
  add constraint users_availability_ok check (availability in ('open', 'limited', 'closed')),
  add constraint users_hours_ok check (availability_hours_week is null or availability_hours_week between 0 and 80),
  add constraint users_links_ok check (public.links_ok(links)),
  add constraint users_looking_for_ok check (public.text_array_subset(looking_for,
    array['teammates','mentor','mentees','feedback','funding','co-founder','volunteers','paid_work'], 8)),
  add constraint users_digest_ok check (email_digest in ('off', 'daily', 'weekly')),
  add constraint users_trust_ok check (trust_level between 0 and 3),
  add constraint users_timezone_len check (timezone is null or char_length(timezone) <= 64);

create unique index if not exists users_handle_key on public.users (handle);
create index if not exists users_trust_idx on public.users (trust_level);
create index if not exists users_discover_idx on public.users (availability) where is_discoverable;

-- New signups get a handle too (extends the 0004 version; same upsert semantics).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_name text := coalesce(nullif(meta->>'name', ''), nullif(meta->>'full_name', ''));
  v_gh text := coalesce(
      nullif(meta->>'github_username', ''),
      nullif(meta->>'user_name', ''),
      nullif(meta->>'preferred_username', ''));
begin
  insert into public.users (id, email, name, github_username, avatar_url, handle)
  values (
    new.id,
    new.email,
    v_name,
    v_gh,
    coalesce(nullif(meta->>'avatar_url', ''), nullif(meta->>'picture', '')),
    public.gen_handle(coalesce(v_gh, v_name), new.id)
  )
  on conflict (id) do update
    set email = excluded.email,
        name = coalesce(excluded.name, public.users.name),
        github_username = coalesce(excluded.github_username, public.users.github_username),
        avatar_url = coalesce(excluded.avatar_url, public.users.avatar_url);
  return new;
end;
$$;

-- Hygiene: trigger functions from 0001/0002 were never revoked. They cannot be invoked as
-- RPCs (trigger functions refuse direct calls) but there is no reason to expose them.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.touch_project_on_comment() from public, anon, authenticated;

-- Client-write guard for the profile row: handle changes are rate limited and
-- reserved names are refused; timezone must be a real IANA zone.
create or replace function public.users_guard_profile()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_client_write() then
    return new;
  end if;
  if new.handle is distinct from old.handle then
    if new.handle = any (array['admin','administrator','root','system','support','help','moderator',
        'mod','staff','official','null','undefined','api','me','you','anonymous','build4good','b4g',
        'settings','login','logout','signup','new','edit','search','feed','people','projects','needs']) then
      raise exception 'handle_reserved' using errcode = '22023';
    end if;
    if old.handle_changed_at is not null and old.handle_changed_at > now() - interval '30 days' then
      raise exception 'handle_changed_recently' using errcode = '22023';
    end if;
    new.handle_changed_at := now();
  end if;
  if new.timezone is distinct from old.timezone and new.timezone is not null
     and not exists (select 1 from pg_timezone_names n where n.name = new.timezone) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists users_guard_profile on public.users;
create trigger users_guard_profile
  before update on public.users
  for each row execute function public.users_guard_profile();
revoke execute on function public.users_guard_profile() from public, anon, authenticated;

-- Column privileges. 0004 left only (name, avatar_url, github_username) updatable.
grant select (
  handle, headline, bio, location, timezone, links, availability,
  availability_hours_week, looking_for, is_discoverable, is_moderator,
  trust_level, post_count, helpful_received_count, accepted_answer_count,
  contribution_count
) on public.users to anon, authenticated;
-- owner-only reads of private prefs happen through own-row selects:
grant select (onboarding_completed_at, email_digest, handle_changed_at) on public.users to authenticated;
grant update (
  handle, headline, bio, location, timezone, links, availability,
  availability_hours_week, looking_for, is_discoverable, onboarding_completed_at,
  email_digest
) on public.users to authenticated;
-- NOTE: is_moderator, trust_level and every *_count column are intentionally absent
-- from the UPDATE grant: they change only through triggers / definer RPCs.

-- ---------------------------------------------------------------------------
-- 3. Disclaimers (versioned text, referenced by posts and attestations)
-- ---------------------------------------------------------------------------

create table if not exists public.disclaimers (
  version text primary key,
  kind text not null check (kind in ('advice', 'attestation')),
  body text not null check (char_length(body) between 20 and 4000),
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists disclaimers_one_current_idx
  on public.disclaimers (kind) where is_current;
alter table public.disclaimers enable row level security;

drop policy if exists "disclaimers are publicly readable" on public.disclaimers;
create policy "disclaimers are publicly readable"
  on public.disclaimers for select using (true);
drop policy if exists "admins manage disclaimers" on public.disclaimers;
create policy "admins manage disclaimers"
  on public.disclaimers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into public.disclaimers (version, kind, body, is_current) values
  ('advice-v1', 'advice',
   'Contributions made under a professional lens (for example legal, architectural, medical or financial) are shared by community members in good faith for discussion. They are general information, not professional advice for your situation, and do not create a professional-client relationship. Verify with a qualified, locally licensed professional before relying on them.',
   true),
  ('attestation-v1', 'attestation',
   'I confirm the professional credential I am declaring is accurate and mine. I understand it is self-declared unless marked verified by a moderator, that build4good does not endorse the advice of any member, and that misrepresenting a credential can lead to removal from the community.',
   true)
on conflict (version) do nothing;

create or replace function public.current_disclaimer_version(p_kind text)
returns text
language sql stable security definer set search_path = public
as $$ select version from public.disclaimers where kind = p_kind and is_current limit 1; $$;
revoke execute on function public.current_disclaimer_version(text) from public;
grant execute on function public.current_disclaimer_version(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Skills taxonomy: disciplines -> skills -> member_skills
-- ---------------------------------------------------------------------------

create table if not exists public.disciplines (
  id smallint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  label text not null check (char_length(label) between 2 and 60),
  description text,
  icon text,
  sort_order smallint not null default 100,
  -- true => contributions under this lens carry the professional-advice disclaimer
  is_professional boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.disciplines enable row level security;

create table if not exists public.skills (
  id int generated always as identity primary key,
  discipline_id smallint not null references public.disciplines(id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,50}$'),
  label text not null check (char_length(label) between 2 and 60),
  aliases text[] not null default '{}',
  is_curated boolean not null default true,
  member_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists skills_discipline_idx on public.skills (discipline_id);
alter table public.skills enable row level security;

create table if not exists public.skill_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  discipline_id smallint references public.disciplines(id) on delete set null,
  label text not null check (char_length(btrim(label)) between 2 and 60),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);
alter table public.skill_requests enable row level security;

create table if not exists public.member_skills (
  user_id uuid not null references public.users(id) on delete cascade,
  skill_id int not null references public.skills(id) on delete cascade,
  -- 1 learning, 2 working, 3 proficient, 4 expert
  level smallint not null default 2 check (level between 1 and 4),
  years smallint check (years is null or years between 0 and 60),
  hours_per_week smallint check (hours_per_week is null or hours_per_week between 0 and 80),
  open_to_mentor boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, skill_id)
);
create index if not exists member_skills_skill_idx on public.member_skills (skill_id, level desc);
create index if not exists member_skills_mentor_idx on public.member_skills (skill_id) where open_to_mentor;
alter table public.member_skills enable row level security;

-- ---- seed taxonomy (reference data; safe to ship to production) -------------

insert into public.disciplines (slug, label, description, sort_order, is_professional) values
  ('architecture',   'Architecture & built environment', 'Architects, planners, civil and structural engineers', 10, true),
  ('legal',          'Law & policy',                     'Lawyers, paralegals, policy and compliance people', 20, true),
  ('design',         'Design & UX',                      'Product, UX, visual and service design', 30, false),
  ('software',       'Software engineering',             'Frontend, backend, mobile, DevOps, security', 40, false),
  ('data-ml',        'Data & ML',                        'Data engineering, analysis, machine learning', 50, false),
  ('geospatial',     'GIS & mapping',                    'Remote sensing, cartography, spatial data', 60, false),
  ('hardware',       'Hardware & embedded',              'Electronics, IoT, sensors, fabrication', 70, false),
  ('writing-comms',  'Writing & communications',         'Writing, editing, storytelling, outreach', 80, false),
  ('research',       'Research & science',               'Academic, user and field research', 90, false),
  ('health',         'Health & medicine',                'Clinicians, public health, mental health', 100, true),
  ('domain',         'Domain expertise',                 'Lived and professional experience in a cause area', 110, false),
  ('funding',        'Funding & finance',                'Grants, fundraising, accounting, sustainability', 120, true),
  ('project-mgmt',   'Project management',               'Facilitation, planning, agile, community ops', 130, false),
  ('translation',    'Translation & localisation',       'Translation, interpretation, localisation', 140, false),
  ('accessibility',  'Accessibility',                    'Inclusive design, assistive tech, WCAG', 150, false),
  ('community',      'Community & outreach',             'Organising, moderation, partnerships, advocacy', 160, false)
on conflict (slug) do nothing;

insert into public.skills (discipline_id, slug, label)
select d.id, v.slug, v.label
from (values
  ('architecture','architecture','Architecture'),
  ('architecture','urban-planning','Urban planning'),
  ('architecture','civil-engineering','Civil engineering'),
  ('architecture','structural-engineering','Structural engineering'),
  ('architecture','sustainable-building','Sustainable building'),
  ('legal','law-general','Law (general)'),
  ('legal','nonprofit-law','Nonprofit & charity law'),
  ('legal','data-privacy-law','Data protection & privacy law'),
  ('legal','open-source-licensing','Open-source licensing'),
  ('legal','housing-tenancy-law','Housing & tenancy law'),
  ('legal','policy-advocacy','Policy & advocacy'),
  ('legal','compliance','Regulatory compliance'),
  ('design','ux-design','UX design'),
  ('design','ui-design','UI / visual design'),
  ('design','service-design','Service design'),
  ('design','design-research','Design research'),
  ('design','branding','Branding'),
  ('design','illustration','Illustration'),
  ('software','frontend','Frontend'),
  ('software','backend','Backend'),
  ('software','mobile','Mobile development'),
  ('software','fullstack','Full-stack'),
  ('software','devops','DevOps / infrastructure'),
  ('software','security-engineering','Security engineering'),
  ('software','qa-testing','QA & testing'),
  ('software','databases','Databases'),
  ('data-ml','data-analysis','Data analysis'),
  ('data-ml','data-engineering','Data engineering'),
  ('data-ml','machine-learning','Machine learning'),
  ('data-ml','nlp','NLP'),
  ('data-ml','data-viz','Data visualisation'),
  ('data-ml','statistics','Statistics'),
  ('geospatial','gis','GIS'),
  ('geospatial','remote-sensing','Remote sensing'),
  ('geospatial','cartography','Cartography'),
  ('geospatial','openstreetmap','OpenStreetMap'),
  ('hardware','embedded','Embedded systems'),
  ('hardware','electronics','Electronics'),
  ('hardware','iot','IoT & sensors'),
  ('hardware','fabrication','Fabrication & 3D printing'),
  ('writing-comms','technical-writing','Technical writing'),
  ('writing-comms','copywriting','Copywriting'),
  ('writing-comms','storytelling','Storytelling & journalism'),
  ('writing-comms','social-media','Social media & outreach'),
  ('writing-comms','video-audio','Video & audio'),
  ('research','academic-research','Academic research'),
  ('research','user-research','User research'),
  ('research','field-research','Field research'),
  ('research','impact-evaluation','Impact evaluation'),
  ('health','clinical','Clinical practice'),
  ('health','public-health','Public health'),
  ('health','mental-health','Mental health'),
  ('health','epidemiology','Epidemiology'),
  ('domain','education','Education'),
  ('domain','environment','Environment & climate'),
  ('domain','agriculture','Agriculture & food'),
  ('domain','humanitarian','Humanitarian & NGO operations'),
  ('domain','housing','Housing'),
  ('domain','disaster-response','Disaster response'),
  ('domain','civic-tech','Civic tech & government'),
  ('domain','animal-welfare','Animal welfare'),
  ('domain','energy','Energy'),
  ('domain','transport','Transport & mobility'),
  ('funding','grant-writing','Grant writing'),
  ('funding','fundraising','Fundraising'),
  ('funding','accounting','Accounting & bookkeeping'),
  ('funding','financial-modelling','Financial modelling'),
  ('funding','sponsorship','Sponsorship & partnerships'),
  ('project-mgmt','project-management','Project management'),
  ('project-mgmt','agile-facilitation','Agile & facilitation'),
  ('project-mgmt','product-management','Product management'),
  ('project-mgmt','community-ops','Community operations'),
  ('translation','translation','Translation'),
  ('translation','interpretation','Interpretation'),
  ('translation','localisation','Localisation (l10n/i18n)'),
  ('accessibility','wcag-auditing','WCAG auditing'),
  ('accessibility','assistive-tech','Assistive technology'),
  ('accessibility','inclusive-design','Inclusive design'),
  ('community','community-organising','Community organising'),
  ('community','moderation','Community moderation'),
  ('community','partnerships','Partnerships & outreach'),
  ('community','volunteer-coordination','Volunteer coordination')
) as v(dslug, slug, label)
join public.disciplines d on d.slug = v.dslug
on conflict (slug) do nothing;

-- ---- RLS --------------------------------------------------------------------

drop policy if exists "disciplines are publicly readable" on public.disciplines;
create policy "disciplines are publicly readable" on public.disciplines for select using (true);
drop policy if exists "admins manage disciplines" on public.disciplines;
create policy "admins manage disciplines" on public.disciplines for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "skills are publicly readable" on public.skills;
create policy "skills are publicly readable" on public.skills for select using (true);
drop policy if exists "admins manage skills" on public.skills;
create policy "admins manage skills" on public.skills for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "owners and admins read skill requests" on public.skill_requests;
create policy "owners and admins read skill requests" on public.skill_requests
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "users request skills" on public.skill_requests;
create policy "users request skills" on public.skill_requests
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "admins triage skill requests" on public.skill_requests;
create policy "admins triage skill requests" on public.skill_requests
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- A member's skills are part of their public profile.
drop policy if exists "member skills are publicly readable" on public.member_skills;
create policy "member skills are publicly readable" on public.member_skills for select using (true);
drop policy if exists "members add their own skills" on public.member_skills;
create policy "members add their own skills" on public.member_skills
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "members edit their own skills" on public.member_skills;
create policy "members edit their own skills" on public.member_skills
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "members remove their own skills" on public.member_skills;
create policy "members remove their own skills" on public.member_skills
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.disciplines, public.skills, public.skill_requests, public.member_skills
  from anon, authenticated;
grant select on public.disciplines, public.skills, public.member_skills to anon, authenticated;
grant insert, update, delete on public.disciplines, public.skills to authenticated;      -- admin policies gate these
grant select, insert (user_id, discipline_id, label), update (status) on public.skill_requests to authenticated;
grant insert (user_id, skill_id, level, years, hours_per_week, open_to_mentor),
      update (level, years, hours_per_week, open_to_mentor),
      delete on public.member_skills to authenticated;
grant all on public.disciplines, public.skills, public.skill_requests, public.member_skills,
  public.disclaimers to service_role;
revoke all on public.disclaimers from anon, authenticated;
grant select on public.disclaimers to anon, authenticated;
grant insert, update, delete on public.disclaimers to authenticated;                      -- admin policies gate these

-- ---- member_skills triggers: cap, counters, denormalised label text ----------

create or replace function public.member_skills_before_write()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.member_skills where user_id = new.user_id) >= 25 then
      raise exception 'too_many_skills' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists member_skills_before_write on public.member_skills;
create trigger member_skills_before_write
  before insert on public.member_skills
  for each row execute function public.member_skills_before_write();

create or replace function public.member_skills_after_write()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare v_uid uuid := coalesce(new.user_id, old.user_id);
begin
  if tg_op = 'INSERT' then
    update public.skills set member_count = member_count + 1 where id = new.skill_id;
  elsif tg_op = 'DELETE' then
    update public.skills set member_count = greatest(member_count - 1, 0) where id = old.skill_id;
  end if;
  -- searchable text for the people tsvector (0010)
  update public.users u
    set skill_labels = coalesce((
      select string_agg(s.label, ' ' order by ms.level desc, s.label)
      from public.member_skills ms join public.skills s on s.id = ms.skill_id
      where ms.user_id = v_uid), '')
    where u.id = v_uid;
  if tg_op = 'INSERT' then
    perform public.recompute_trust_level(v_uid);   -- "headline + one skill" can promote to member
  end if;
  return null;
end;
$$;
drop trigger if exists member_skills_after_write on public.member_skills;
create trigger member_skills_after_write
  after insert or delete on public.member_skills
  for each row execute function public.member_skills_after_write();
revoke execute on function public.member_skills_before_write(), public.member_skills_after_write()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Sanctions, participation gate, trust ladder, scaled rate limits
-- ---------------------------------------------------------------------------

create table if not exists public.user_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('warning', 'mute', 'suspend')),
  reason text not null check (char_length(btrim(reason)) between 1 and 1000),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,                       -- null = until revoked (warning: informational)
  revoked_at timestamptz,
  revoked_by uuid references public.users(id) on delete set null,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists user_sanctions_active_idx
  on public.user_sanctions (user_id) where revoked_at is null;
alter table public.user_sanctions enable row level security;

create or replace function public.is_moderator()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select u.is_moderator or u.is_admin from public.users u where u.id = auth.uid()), false);
$$;
revoke execute on function public.is_moderator() from public;
grant execute on function public.is_moderator() to anon, authenticated;

drop policy if exists "owners and moderators read sanctions" on public.user_sanctions;
create policy "owners and moderators read sanctions" on public.user_sanctions
  for select to authenticated using (user_id = auth.uid() or public.is_moderator());
revoke all on public.user_sanctions from anon, authenticated;
grant select on public.user_sanctions to authenticated;
grant all on public.user_sanctions to service_role;
-- writes only through sanction_user() / revoke_sanction() (0009)

create or replace function public.trust_level_of(p_uid uuid)
returns smallint
language sql stable security definer set search_path = public
as $$ select coalesce((select trust_level from public.users where id = p_uid), 0)::smallint; $$;
revoke execute on function public.trust_level_of(uuid) from public, anon, authenticated;

-- Trusted = level >= 2.
create or replace function public.is_trusted(p_uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$ select public.trust_level_of(p_uid) >= 2; $$;
revoke execute on function public.is_trusted(uuid) from public;
grant execute on function public.is_trusted(uuid) to anon, authenticated;

-- May the caller write community content right now? (signed in, not muted/suspended)
create or replace function public.can_participate()
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null
     and not exists (
       select 1 from public.user_sanctions s
       where s.user_id = auth.uid()
         and s.kind in ('mute', 'suspend')
         and s.revoked_at is null
         and s.starts_at <= now()
         and (s.ends_at is null or s.ends_at > now()));
$$;
revoke execute on function public.can_participate() from public;
grant execute on function public.can_participate() to anon, authenticated;

-- Rate limit whose ceiling grows with the author's trust level:
-- level 0 x1, level 1 x2, level 2 x4, level 3 x8. Wraps 0004's check_rate_limit.
create or replace function public.check_rate_limit_scaled(p_action text, p_base_max int, p_window interval)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  v_lvl smallint;
begin
  if auth.uid() is null then
    return;
  end if;
  v_lvl := public.trust_level_of(auth.uid());
  perform public.check_rate_limit(
    p_action,
    p_base_max * case when v_lvl >= 3 then 8 when v_lvl = 2 then 4 when v_lvl = 1 then 2 else 1 end,
    p_window);
end;
$$;
revoke execute on function public.check_rate_limit_scaled(text, int, interval) from public, anon, authenticated;
grant execute on function public.check_rate_limit_scaled(text, int, interval) to service_role;

-- Trust ladder (documented in DATA_MODEL.md section 11):
--   0 new      default. Tight limits, link holds, cannot endorse or open offers beyond 5/day.
--   1 member   account >= 24h AND (>= 2 visible posts OR headline + one skill on the profile)
--   2 trusted  account >= 30d AND >= 10 posts AND >= 5 helpful/insightful received
--   3 steward  assigned manually by an admin; never auto-changed
-- Any active mute/suspend, or 2+ sanctions in the last 90 days, caps the level at 0/1.
create or replace function public.recompute_trust_level(p_uid uuid)
returns smallint
language plpgsql
security definer set search_path = public
as $$
declare
  u public.users%rowtype;
  v_new smallint;
  v_active boolean;
  v_recent int;
  v_has_skill boolean;
begin
  select * into u from public.users where id = p_uid;
  if not found then return 0; end if;
  if u.trust_level >= 3 then return u.trust_level; end if;

  select exists (select 1 from public.user_sanctions s
                 where s.user_id = p_uid and s.kind in ('mute','suspend') and s.revoked_at is null
                   and (s.ends_at is null or s.ends_at > now())),
         (select count(*) from public.user_sanctions s
           where s.user_id = p_uid and s.created_at > now() - interval '90 days' and s.revoked_at is null)
    into v_active, v_recent;
  v_has_skill := exists (select 1 from public.member_skills where user_id = p_uid);

  v_new := 0;
  if u.created_at <= now() - interval '24 hours'
     and (u.post_count >= 2 or (u.headline is not null and v_has_skill)) then
    v_new := 1;
  end if;
  if u.created_at <= now() - interval '30 days' and u.post_count >= 10 and u.helpful_received_count >= 5 then
    v_new := 2;
  end if;
  if v_active then v_new := 0; elsif v_recent >= 2 then v_new := least(v_new, 1); end if;

  if v_new is distinct from u.trust_level then
    update public.users set trust_level = v_new where id = p_uid;
  end if;
  return v_new;
end;
$$;
revoke execute on function public.recompute_trust_level(uuid) from public, anon, authenticated;
grant execute on function public.recompute_trust_level(uuid) to service_role;

-- Cron entry point (Cloudflare Cron Trigger -> service-role RPC, hourly).
create or replace function public.recompute_all_trust_levels()
returns int
language plpgsql
security definer set search_path = public
as $$
declare r record; n int := 0;
begin
  for r in select id from public.users where trust_level < 3 loop
    perform public.recompute_trust_level(r.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.recompute_all_trust_levels() from public, anon, authenticated;
grant execute on function public.recompute_all_trust_levels() to service_role;

create or replace function public.users_after_counters()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  perform public.recompute_trust_level(new.id);
  return null;
end;
$$;
drop trigger if exists users_after_counters on public.users;
create trigger users_after_counters
  after update of post_count, helpful_received_count, headline on public.users
  for each row execute function public.users_after_counters();
revoke execute on function public.users_after_counters() from public, anon, authenticated;
