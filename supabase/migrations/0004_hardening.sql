-- 0004: security + integrity hardening, moderation, rate limits, auto-promote.
--
-- Conventions used below:
--   * "client roles" = anon / authenticated (what PostgREST connects as).
--   * SECURITY DEFINER functions run as the function owner, so inside them
--     `current_user` is NOT a client role. Guard triggers use that to tell a
--     direct client write (must be policed) from a trusted server-side RPC
--     (already policed by its own checks).
--   * Supabase grants EXECUTE on new functions to PUBLIC/anon/authenticated by
--     default, so every new function below revokes first, then grants explicitly.
--   * Activity logging moves into triggers / definer RPCs: clients can no longer
--     insert into activity_log at all.

-- ---------------------------------------------------------------------------
-- 0. Baseline privilege cleanup
-- ---------------------------------------------------------------------------

-- TRUNCATE / REFERENCES / TRIGGER are not covered by RLS. Supabase default
-- privileges may hand them to client roles, so strip them everywhere.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format(
      'revoke truncate, references, trigger on public.%I from anon, authenticated',
      t.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 1. users: no self-promotion to admin; no anonymous email scraping
-- ---------------------------------------------------------------------------

-- Previously table-level privileges (Supabase defaults) let a signed-in user
-- UPDATE is_admin / email on their own row. Lock down to profile fields only.
revoke all on public.users from anon, authenticated;
grant select (id, name, github_username, avatar_url, is_admin, created_at)
  on public.users to anon;
-- Authenticated keep email (admin screens read it).
-- TODO(privacy): move email behind an admin-only RPC and drop it from here.
grant select (id, email, name, github_username, avatar_url, is_admin, created_at)
  on public.users to authenticated;
grant update (name, avatar_url, github_username) on public.users to authenticated;
grant all on public.users to service_role;

-- GitHub OAuth stores the handle as user_name / preferred_username and the
-- display name as full_name.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.users (id, email, name, github_username, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(nullif(meta->>'name', ''), nullif(meta->>'full_name', '')),
    coalesce(
      nullif(meta->>'github_username', ''),
      nullif(meta->>'user_name', ''),
      nullif(meta->>'preferred_username', '')
    ),
    coalesce(nullif(meta->>'avatar_url', ''), nullif(meta->>'picture', ''))
  )
  on conflict (id) do update
    set email = excluded.email,
        name = coalesce(excluded.name, public.users.name),
        github_username = coalesce(excluded.github_username, public.users.github_username),
        avatar_url = coalesce(excluded.avatar_url, public.users.avatar_url);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Rate limiting
-- ---------------------------------------------------------------------------

create table public.rate_limits (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  action text not null,
  created_at timestamptz not null default now()
);
create index rate_limits_lookup_idx on public.rate_limits (user_id, action, created_at desc);
alter table public.rate_limits enable row level security;  -- no policies: invisible to clients
revoke all on public.rate_limits from anon, authenticated;
grant all on public.rate_limits to service_role;

-- Raises SQLSTATE 'RL001' (message 'rate_limited') when auth.uid() has already
-- performed p_action p_max times in the last p_window. Otherwise records the
-- event. No-op without a signed-in user (seeds, service role, migrations).
create or replace function public.check_rate_limit(p_action text, p_max int, p_window interval)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
begin
  if v_uid is null then
    return;
  end if;
  -- serialize concurrent calls for the same (user, action)
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_action, 0));

  delete from public.rate_limits
    where user_id = v_uid and action = p_action
      and created_at < now() - greatest(p_window, interval '1 day');

  select count(*) into v_count from public.rate_limits
    where user_id = v_uid and action = p_action and created_at > now() - p_window;

  if v_count >= p_max then
    raise exception 'rate_limited' using errcode = 'RL001';
  end if;

  insert into public.rate_limits (user_id, action) values (v_uid, p_action);
end;
$$;
revoke execute on function public.check_rate_limit(text, int, interval) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, int, interval) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Shared helpers
-- ---------------------------------------------------------------------------

-- True when the write comes straight from a client role (PostgREST), false
-- inside SECURITY DEFINER functions, service_role and superusers.
create or replace function public.is_client_write()
returns boolean
language sql stable
as $$ select current_user in ('anon', 'authenticated'); $$;

-- When 'on', the logging triggers stay quiet (seeding, or RPCs that write
-- their own, richer activity row).
create or replace function public.activity_log_suppressed()
returns boolean
language sql stable
as $$ select coalesce(current_setting('app.skip_activity_log', true), '') = 'on'; $$;

-- Array sanity: at most p_max_items entries, each non-blank and <= p_max_len.
create or replace function public.text_array_ok(p_arr text[], p_max_items int, p_max_len int)
returns boolean
language sql immutable
as $$
  select coalesce(cardinality(p_arr), 0) <= p_max_items
     and not exists (
       select 1 from unnest(coalesce(p_arr, '{}'::text[])) e
       where e is null or char_length(btrim(e)) = 0 or char_length(e) > p_max_len
     );
$$;

-- Mirror of ALLOWED_TRANSITIONS in lib/lifecycle.ts. Keep the two in sync.
-- archived -> active is deliberately NOT here: it is only possible through
-- public.continue_project() (which is a definer RPC and bypasses the guard).
create or replace function public.is_valid_status_transition(p_from text, p_to text)
returns boolean
language sql immutable
as $$
  select case p_from
    when 'idea'       then p_to in ('needs-repo', 'paused', 'archived')
    when 'needs-repo' then p_to in ('idea', 'active', 'paused', 'archived')
    when 'active'     then p_to in ('sponsored', 'shipped', 'paused', 'archived')
    when 'sponsored'  then p_to in ('active', 'shipped', 'paused', 'archived')
    when 'shipped'    then p_to in ('active', 'paused', 'archived')
    when 'paused'     then p_to in ('idea', 'needs-repo', 'active', 'sponsored', 'archived')
    else false
  end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Columns: soft-delete / moderation, flag workflow
-- ---------------------------------------------------------------------------

alter table public.projects
  add column hidden_at timestamptz,
  add column hidden_reason text;
alter table public.comments
  add column hidden_at timestamptz,
  add column hidden_reason text;
create index projects_hidden_idx on public.projects (hidden_at) where hidden_at is not null;
create index comments_hidden_idx on public.comments (hidden_at) where hidden_at is not null;

alter table public.flags
  add column status text not null default 'open'
    check (status in ('open', 'dismissed', 'actioned')),
  add column resolved_by uuid references public.users(id) on delete set null,
  add column resolved_at timestamptz;

-- one report per user per item
delete from public.flags f
  using public.flags g
  where f.user_id = g.user_id and f.item_type = g.item_type and f.item_id = g.item_id
    and (f.created_at, f.id) > (g.created_at, g.id);
alter table public.flags
  add constraint flags_one_per_user_item unique (user_id, item_type, item_id);
create index flags_status_idx on public.flags (status, created_at desc);

-- ---------------------------------------------------------------------------
-- 5. Validation constraints
-- ---------------------------------------------------------------------------

alter table public.projects
  add constraint projects_title_len check (char_length(btrim(title)) between 3 and 120),
  add constraint projects_summary_len check (char_length(btrim(summary)) between 1 and 500),
  add constraint projects_body_len check (char_length(body) <= 20000),
  add constraint projects_help_needed_ok check (public.text_array_ok(help_needed, 10, 60)),
  add constraint projects_features_ok check (public.text_array_ok(features, 40, 80)),
  add constraint projects_tech_stack_ok check (public.text_array_ok(tech_stack, 40, 80)),
  add constraint projects_repo_url_ok check (
    existing_repo_url is null
    or (existing_repo_url ~* '^https?://[^[:space:]]+$' and char_length(existing_repo_url) <= 500)
  ),
  add constraint projects_discord_request_len check (
    discord_channel_request is null or char_length(discord_channel_request) <= 200
  ),
  add constraint projects_hidden_reason_len check (
    hidden_reason is null or char_length(hidden_reason) <= 500
  );

alter table public.comments
  add constraint comments_body_len check (char_length(btrim(body)) between 1 and 5000),
  add constraint comments_hidden_reason_len check (
    hidden_reason is null or char_length(hidden_reason) <= 500
  );

alter table public.flags
  add constraint flags_reason_len check (char_length(btrim(reason)) between 1 and 500);

alter table public.tag_requests
  add constraint tag_requests_label_len check (char_length(btrim(label)) between 1 and 60);

-- ---------------------------------------------------------------------------
-- 6. projects: guard trigger (role gaps), logging triggers, rate limit
-- ---------------------------------------------------------------------------

create or replace function public.projects_guard_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Trusted paths (definer RPCs, service role, superuser) skip the guard.
  if not public.is_client_write() then
    return new;
  end if;

  if not public.can_manage_project(old.id) then
    -- fact editors: features / tech_stack / updated_at and nothing else
    if (to_jsonb(new) - 'features' - 'tech_stack' - 'updated_at')
       is distinct from
       (to_jsonb(old) - 'features' - 'tech_stack' - 'updated_at') then
      raise exception 'fact editors may only change features and tech_stack'
        using errcode = '42501';
    end if;
  end if;

  if new.status is distinct from old.status
     and not public.is_valid_status_transition(old.status, new.status) then
    raise exception 'invalid status transition % -> %', old.status, new.status
      using errcode = 'ST001';
  end if;

  if new.status is distinct from old.status or new.title is distinct from old.title
     or new.summary is distinct from old.summary or new.body is distinct from old.body
     or new.features is distinct from old.features
     or new.tech_stack is distinct from old.tech_stack then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger projects_guard_update
  before update on public.projects
  for each row execute function public.projects_guard_update();

create or replace function public.projects_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  perform public.check_rate_limit('create_project', 5, interval '1 hour');
  return new;
end;
$$;

create trigger projects_before_insert
  before insert on public.projects
  for each row execute function public.projects_before_insert();

create or replace function public.projects_log_changes()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if public.activity_log_suppressed() then
    return null;
  end if;

  if tg_op = 'INSERT' then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (new.id, new.proposer_id, 'project_created', jsonb_build_object('status', new.status));
    return null;
  end if;

  if new.status is distinct from old.status then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (new.id, auth.uid(), 'status_changed',
              jsonb_build_object('old_status', old.status, 'new_status', new.status));
  end if;
  if new.features is distinct from old.features then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (new.id, auth.uid(), 'fact_sheet_updated',
              jsonb_build_object('field', 'features', 'old', to_jsonb(old.features), 'new', to_jsonb(new.features)));
  end if;
  if new.tech_stack is distinct from old.tech_stack then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (new.id, auth.uid(), 'fact_sheet_updated',
              jsonb_build_object('field', 'tech_stack', 'old', to_jsonb(old.tech_stack), 'new', to_jsonb(new.tech_stack)));
  end if;
  return null;
end;
$$;

create trigger projects_log_insert
  after insert on public.projects
  for each row execute function public.projects_log_changes();
create trigger projects_log_update
  after update on public.projects
  for each row execute function public.projects_log_changes();

-- role grants are logged by trigger (self-granted maintainer rows from
-- create_project / continue_project write their own, better activity rows).
create or replace function public.project_roles_log()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if public.activity_log_suppressed() then
    return null;
  end if;
  if new.role = 'fact_editor' or new.granted_by is distinct from new.user_id then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (new.project_id, coalesce(new.granted_by, auth.uid()), 'role_granted',
              jsonb_build_object('role', new.role, 'user_id', new.user_id));
  end if;
  return null;
end;
$$;

create trigger project_roles_log
  after insert on public.project_roles
  for each row execute function public.project_roles_log();

-- ---------------------------------------------------------------------------
-- 7. comments / flags / tag_requests: rate limits + flag item validation
-- (check_rate_limit is a no-op without auth.uid(), so seeds / service role pass)
-- ---------------------------------------------------------------------------

create or replace function public.comments_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  perform public.check_rate_limit('comment', 30, interval '1 hour');
  return new;
end;
$$;
create trigger comments_before_insert
  before insert on public.comments
  for each row execute function public.comments_before_insert();

create or replace function public.flags_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.item_type = 'project' then
    perform 1 from public.projects where id = new.item_id;
  else
    perform 1 from public.comments where id = new.item_id;
  end if;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  perform public.check_rate_limit('flag', 20, interval '1 hour');
  return new;
end;
$$;
create trigger flags_before_insert
  before insert on public.flags
  for each row execute function public.flags_before_insert();

create or replace function public.tag_requests_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  perform public.check_rate_limit('tag_request', 5, interval '1 day');
  return new;
end;
$$;
create trigger tag_requests_before_insert
  before insert on public.tag_requests
  for each row execute function public.tag_requests_before_insert();

revoke execute on function
  public.projects_guard_update(), public.projects_before_insert(),
  public.projects_log_changes(), public.project_roles_log(),
  public.comments_before_insert(), public.flags_before_insert(),
  public.tag_requests_before_insert()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. Upvotes: idempotent toggle RPC + auto-promote
-- ---------------------------------------------------------------------------

-- Replaces the count bump from 0002. When an 'idea' reaches 3 upvotes it moves
-- to 'needs-repo'. 3 must match REPO_UPVOTE_THRESHOLD in lib/constants.ts.
create or replace function public.bump_upvote_count()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_count int;
  v_status text;
  v_prev text;
begin
  if tg_op = 'INSERT' then
    update public.projects
      set upvote_count = upvote_count + 1
      where id = new.project_id
      returning upvote_count, status into v_count, v_status;

    if v_status = 'idea' and v_count >= 3 then
      v_prev := coalesce(current_setting('app.skip_activity_log', true), '');
      perform set_config('app.skip_activity_log', 'on', true);
      update public.projects
        set status = 'needs-repo', updated_at = now()
        where id = new.project_id and status = 'idea';
      perform set_config('app.skip_activity_log', v_prev, true);

      insert into public.activity_log (project_id, actor_id, action, meta)
        values (new.project_id, null, 'auto_promoted',
                jsonb_build_object('old_status', 'idea', 'new_status', 'needs-repo',
                                   'upvotes', v_count, 'threshold', 3));
    end if;
  elsif tg_op = 'DELETE' then
    update public.projects
      set upvote_count = greatest(upvote_count - 1, 0)
      where id = old.project_id;
  end if;
  return null;
end;
$$;
revoke execute on function public.bump_upvote_count() from public, anon, authenticated;

-- Security invoker: RLS (hidden projects, own user_id) still applies.
create or replace function public.toggle_upvote(p_project_id uuid)
returns table(upvoted boolean, count int, promoted boolean)
language plpgsql
security invoker set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_before text;
  v_after text;
  v_cnt int;
  v_inserted boolean;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  select status into v_before from public.projects where id = p_project_id;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;

  insert into public.upvotes (project_id, user_id)
    values (p_project_id, v_uid)
    on conflict (project_id, user_id) do nothing;
  v_inserted := found;

  if not v_inserted then
    delete from public.upvotes where project_id = p_project_id and user_id = v_uid;
  end if;

  select p.upvote_count, p.status into v_cnt, v_after
    from public.projects p where p.id = p_project_id;

  return query select v_inserted, v_cnt,
    (v_inserted and v_before = 'idea' and v_after = 'needs-repo');
end;
$$;
revoke execute on function public.toggle_upvote(uuid) from public, anon;
grant execute on function public.toggle_upvote(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Webhook for server-side use only (never exposed to client roles)
-- ---------------------------------------------------------------------------

-- Read via a service-role client (lib/supabase/admin.ts) from server actions
-- that need to notify Discord on behalf of the system (e.g. auto-promotion).
create or replace function public.project_webhook_internal(p_project_id uuid)
returns text
language sql stable
security definer set search_path = public
as $$
  select p.discord_webhook_url from public.projects p where p.id = p_project_id;
$$;
revoke execute on function public.project_webhook_internal(uuid) from public, anon, authenticated;
grant execute on function public.project_webhook_internal(uuid) to service_role;

-- set_project_webhook now logs itself (clients can no longer write activity).
create or replace function public.set_project_webhook(p_project_id uuid, p_url text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.can_manage_project(p_project_id) then
    raise exception 'not allowed to manage this project' using errcode = '42501';
  end if;
  update public.projects
    set discord_webhook_url = nullif(btrim(p_url), '')
    where id = p_project_id;
  insert into public.activity_log (project_id, actor_id, action, meta)
    values (p_project_id, auth.uid(), 'webhook_updated',
            jsonb_build_object('field', 'discord_webhook_url', 'set', nullif(btrim(p_url), '') is not null));
end;
$$;
revoke execute on function public.set_project_webhook(uuid, text) from public, anon;
grant execute on function public.set_project_webhook(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. create_project (atomic) / continue_project (guarded)
-- ---------------------------------------------------------------------------

-- Security invoker: every insert goes through RLS as the caller. One
-- transaction => project + tags + maintainer role (+ trigger-written log) or nothing.
-- Slug collisions retry with -2, -3 ... then a random suffix.
create or replace function public.create_project(
  p_title text,
  p_summary text,
  p_body text,
  p_slug text,
  p_help_needed text[] default '{}',
  p_existing_repo_url text default null,
  p_discord_channel_request text default null,
  p_tag_slugs text[] default '{}'
)
returns text
language plpgsql
security invoker set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_root text := coalesce(nullif(btrim(p_slug), ''), 'project');
  v_slug text;
  v_id uuid;
  v_attempt int := 0;
  v_tags text[] := coalesce(p_tag_slugs, '{}'::text[]);
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_slug := case
      when v_attempt = 1 then v_root
      when v_attempt <= 5 then v_root || '-' || v_attempt
      else v_root || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6)
    end;
    begin
      insert into public.projects (
        slug, title, summary, body, help_needed,
        existing_repo_url, discord_channel_request, proposer_id
      ) values (
        v_slug, btrim(p_title), btrim(p_summary), coalesce(p_body, ''),
        coalesce(p_help_needed, '{}'),
        nullif(btrim(p_existing_repo_url), ''), nullif(btrim(p_discord_channel_request), ''), v_uid
      ) returning id into v_id;
      exit;
    exception when unique_violation then
      -- only the slug can collide; give up after a handful of tries
      if v_attempt >= 8 then raise; end if;
    end;
  end loop;

  insert into public.project_tags (project_id, tag_id)
    select v_id, t.id from public.tags t
    where t.is_curated and t.slug = any (v_tags[1:5]);

  insert into public.project_roles (project_id, user_id, granted_by, role)
    values (v_id, v_uid, v_uid, 'maintainer');

  -- 'project_created' is written by the projects_log_insert trigger.
  return v_slug;
end;
$$;
revoke execute on function public.create_project(text, text, text, text, text[], text, text, text[]) from public, anon;
grant execute on function public.create_project(text, text, text, text, text[], text, text, text[]) to authenticated;

-- Reviving an archived project.
--   * The proposer / a maintainer / an admin can do it any time.
--   * Anyone else must wait until it has been archived for 7 days (so a
--     random user cannot grab a project the day its team archives it).
-- archived -> active is intentionally absent from the normal transition
-- matrix (is_valid_status_transition); this definer RPC is the only way.
-- SQLSTATEs: CP001 too soon (detail = whole days left), CP002 not archived,
-- NF001 not found, 42501 not signed in.
create or replace function public.continue_project(p_project_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_proj public.projects%rowtype;
  v_privileged boolean;
  v_archived_at timestamptz;
  v_ready_at timestamptz;
  v_prev text;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  select * into v_proj from public.projects where id = p_project_id for update;
  if not found or (v_proj.hidden_at is not null and not public.is_admin()
                   and v_proj.proposer_id is distinct from v_uid) then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if v_proj.status <> 'archived' then
    raise exception 'project is not archived' using errcode = 'CP002';
  end if;

  v_privileged := public.can_manage_project(p_project_id);
  if not v_privileged then
    select max(a.created_at) into v_archived_at
      from public.activity_log a
      where a.project_id = p_project_id
        and a.action = 'status_changed'
        and a.meta->>'new_status' = 'archived';
    v_archived_at := coalesce(v_archived_at, v_proj.updated_at);
    v_ready_at := v_archived_at + interval '7 days';
    if now() < v_ready_at then
      raise exception 'continue_too_soon' using errcode = 'CP001',
        detail = ceil(extract(epoch from (v_ready_at - now())) / 86400)::int::text;
    end if;
  end if;

  insert into public.project_roles (project_id, user_id, granted_by, role)
    values (p_project_id, v_uid, v_uid, 'maintainer')
    on conflict (project_id, user_id, role) do nothing;

  v_prev := coalesce(current_setting('app.skip_activity_log', true), '');
  perform set_config('app.skip_activity_log', 'on', true);
  update public.projects set status = 'active', updated_at = now() where id = p_project_id;
  perform set_config('app.skip_activity_log', v_prev, true);

  insert into public.activity_log (project_id, actor_id, action, meta)
    values (p_project_id, v_uid, 'continued',
            jsonb_build_object('old_status', 'archived', 'new_status', 'active',
                               'via', case when v_privileged then 'team' else 'community' end));
end;
$$;
revoke execute on function public.continue_project(uuid) from public, anon;
grant execute on function public.continue_project(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 11. find_user_for_grant: exact match, managers only
-- ---------------------------------------------------------------------------

-- Exact, case-insensitive match on email OR github_username (a leading '@' is
-- ignored). Only people who manage at least one project (or admins) may call
-- it, and it is rate limited, so it cannot be used to harvest accounts.
-- Returns 0..2 rows (2 = ambiguous).
create or replace function public.find_user_for_grant(p_identifier text)
returns table(id uuid, name text, github_username text)
language plpgsql
security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ident text := lower(btrim(coalesce(p_identifier, '')));
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if not (
    public.is_admin()
    or exists (select 1 from public.projects p where p.proposer_id = v_uid)
    or exists (select 1 from public.project_roles r where r.user_id = v_uid and r.role = 'maintainer')
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_ident = '' or char_length(v_ident) > 254 then
    return;
  end if;

  perform public.check_rate_limit('find_user', 30, interval '1 hour');

  return query
    select u.id, u.name, u.github_username
    from public.users u
    where lower(u.email) = v_ident
       or lower(u.github_username) = ltrim(v_ident, '@')
    limit 2;
end;
$$;
revoke execute on function public.find_user_for_grant(text) from public, anon;
grant execute on function public.find_user_for_grant(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 12. Moderation RPCs (admin only)
-- ---------------------------------------------------------------------------

create or replace function public.moderate_item(
  p_item_type text, p_item_id uuid, p_hide boolean, p_reason text default null
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_project_id uuid;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  if p_item_type = 'project' then
    update public.projects
      set hidden_at = case when p_hide then now() else null end,
          hidden_reason = case when p_hide then v_reason else null end
      where id = p_item_id
      returning id into v_project_id;
  elsif p_item_type = 'comment' then
    update public.comments
      set hidden_at = case when p_hide then now() else null end,
          hidden_reason = case when p_hide then v_reason else null end
      where id = p_item_id
      returning project_id into v_project_id;
  else
    raise exception 'invalid item type' using errcode = '22023';
  end if;

  if v_project_id is null then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;

  insert into public.activity_log (project_id, actor_id, action, meta)
    values (v_project_id, auth.uid(),
            case when p_hide then 'item_hidden' else 'item_unhidden' end,
            jsonb_build_object('item_type', p_item_type, 'item_id', p_item_id, 'reason', v_reason));
end;
$$;
revoke execute on function public.moderate_item(text, uuid, boolean, text) from public, anon;
grant execute on function public.moderate_item(text, uuid, boolean, text) to authenticated;

create or replace function public.resolve_flag(p_flag_id uuid, p_resolution text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_flag public.flags%rowtype;
  v_project_id uuid;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_resolution not in ('dismissed', 'actioned') then
    raise exception 'invalid resolution' using errcode = '22023';
  end if;

  update public.flags
    set status = p_resolution, resolved_by = auth.uid(), resolved_at = now()
    where id = p_flag_id
    returning * into v_flag;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;

  if v_flag.item_type = 'project' then
    v_project_id := v_flag.item_id;
  else
    select c.project_id into v_project_id from public.comments c where c.id = v_flag.item_id;
  end if;
  if v_project_id is not null then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (v_project_id, auth.uid(), 'flag_resolved',
              jsonb_build_object('flag_id', p_flag_id, 'resolution', p_resolution,
                                 'item_type', v_flag.item_type, 'item_id', v_flag.item_id));
  end if;
end;
$$;
revoke execute on function public.resolve_flag(uuid, text) from public, anon;
grant execute on function public.resolve_flag(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 13. Row Level Security + column privileges
-- ---------------------------------------------------------------------------

-- projects ------------------------------------------------------------------
drop policy "projects are publicly readable" on public.projects;
create policy "visible projects are readable"
  on public.projects for select
  using (hidden_at is null or public.is_admin() or proposer_id = auth.uid());

-- No hard delete from the client: proposers archive (status) instead and
-- admins hide (moderate_item).
drop policy "proposers can delete their projects" on public.projects;
revoke delete on public.projects from anon, authenticated;

drop policy "proposers can update their projects" on public.projects;
drop policy "fact sheet editors can update projects" on public.projects;
create policy "editors can update visible projects"
  on public.projects for update to authenticated
  using (public.can_edit_factsheet(id) and (hidden_at is null or public.is_admin()))
  with check (public.can_edit_factsheet(id));

revoke select on public.projects from anon, authenticated;
grant select (
  id, slug, title, summary, body, status, features, tech_stack, help_needed,
  existing_repo_url, discord_channel_request, proposer_id, upvote_count,
  featured, created_at, updated_at, hidden_at, hidden_reason
) on public.projects to anon, authenticated;

-- Clients used to be able to insert featured / upvote_count / timestamps.
-- status is also omitted so new projects always start as 'idea'.
revoke insert on public.projects from anon, authenticated;
grant insert (
  slug, title, summary, body, features, tech_stack, help_needed,
  existing_repo_url, discord_channel_request, proposer_id
) on public.projects to authenticated;

-- (update grant from 0003 is unchanged: title, summary, body, status, features,
--  tech_stack, help_needed, existing_repo_url, discord_channel_request, updated_at;
--  the guard trigger narrows what each role may actually change.)

-- comments ------------------------------------------------------------------
drop policy "comments are publicly readable" on public.comments;
create policy "visible comments are readable"
  on public.comments for select
  using (hidden_at is null or public.is_admin() or user_id = auth.uid());

drop policy "users write their own comments" on public.comments;
create policy "users write their own comments"
  on public.comments for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.projects p where p.id = project_id)  -- RLS: not hidden
  );

revoke update on public.comments from anon, authenticated;
revoke insert on public.comments from anon, authenticated;
grant insert (project_id, user_id, body, is_suggestion) on public.comments to authenticated;

-- upvotes -------------------------------------------------------------------
drop policy "users add their own upvotes" on public.upvotes;
create policy "users add their own upvotes"
  on public.upvotes for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.projects p where p.id = project_id)
  );
revoke update on public.upvotes from anon, authenticated;

-- flags: admins read all, reporters read their own -------------------------
drop policy "flags are publicly readable" on public.flags;
create policy "reporters and admins read flags"
  on public.flags for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy "users create their own flags" on public.flags;
create policy "users create their own flags"
  on public.flags for insert to authenticated
  with check (user_id = auth.uid());

revoke all on public.flags from anon, authenticated;
grant select on public.flags to authenticated;
grant insert (item_type, item_id, user_id, reason) on public.flags to authenticated;
grant all on public.flags to service_role;
-- resolution happens only through resolve_flag()

-- tag_requests: owner reads own, admins read all ----------------------------
drop policy "tag requests are publicly readable" on public.tag_requests;
create policy "owners and admins read tag requests"
  on public.tag_requests for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

revoke select, insert, update, delete on public.tag_requests from anon, authenticated;
grant select on public.tag_requests to authenticated;
grant insert (label, user_id) on public.tag_requests to authenticated;
grant update (status) on public.tag_requests to authenticated;

-- activity_log: read-only for clients; moderation noise stays admin-only -----
drop policy "users write activity as themselves" on public.activity_log;
revoke insert, update, delete on public.activity_log from anon, authenticated;

drop policy "activity is publicly readable" on public.activity_log;
create policy "activity of visible projects is readable"
  on public.activity_log for select
  using (
    (action not in ('item_hidden', 'item_unhidden', 'flag_resolved') or public.is_admin())
    and exists (select 1 from public.projects p where p.id = project_id)
  );

-- project_roles: keep policies, only fact_editor / maintainer inserts by managers
revoke update, delete on public.project_roles from anon, authenticated;

-- projects.updated_at / comments keep working: touch_project_on_comment is definer.
