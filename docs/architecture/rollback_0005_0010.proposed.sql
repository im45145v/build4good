-- =============================================================================
-- ROLLBACK for proposed migrations 0005..0010  (rollback_0005_0010.proposed.sql)
-- =============================================================================
-- DESTRUCTIVE: drops every table, view, function and column introduced by
-- 0005..0010 (all forum/needs/build/notification data is LOST; export first).
-- The legacy `comments` table is never modified by 0006 (only its INSERT policy
-- and one sync trigger), so comment data is preserved.
-- Run as a superuser / migration owner inside one transaction.
-- NOT restored: extension pg_trgm (left installed; harmless), data in
-- columns dropped from users/projects/flags.
-- =============================================================================
begin;

-- 1. Restore 0004 policies / constraints on pre-existing tables ----------------
drop policy if exists "users write their own comments" on public.comments;
create policy "users write their own comments"
  on public.comments for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.projects p where p.id = project_id)
  );

drop policy if exists "reporters and moderators read flags" on public.flags;
drop policy if exists "reporters and admins read flags" on public.flags;
create policy "reporters and admins read flags"
  on public.flags for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- flags rows about new item types cannot satisfy the old check: remove them
delete from public.flags where item_type not in ('project', 'comment');
alter table public.flags drop constraint if exists flags_item_type_check;
alter table public.flags add constraint flags_item_type_check check (item_type in ('project', 'comment'));
alter table public.flags drop constraint if exists flags_category_check;
drop index if exists public.flags_item_idx;
revoke insert (category) on public.flags from authenticated;

-- 2. Drop triggers 0005..0010 attached to pre-existing tables ------------------
drop trigger if exists comments_sync_to_posts on public.comments;
drop trigger if exists flags_after_insert on public.flags;
drop trigger if exists project_roles_sync_team on public.project_roles;
drop trigger if exists projects_add_proposer_to_team on public.projects;
drop trigger if exists projects_close_needs_on_archive on public.projects;
drop trigger if exists users_after_counters on public.users;
drop trigger if exists users_guard_profile on public.users;

-- 3. Restore 0004 function bodies (verbatim from 0004_hardening.sql) -----------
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

-- 4. Drop views / matview / tables (children first via CASCADE) ----------------
drop materialized view if exists public.hot_threads_mv cascade;
drop view if exists public.feed_events, public.flag_queue, public.member_discipline_stats,
                    public.project_contributors cascade;

do $$
declare r record;
  base_tables text[] := array['activity_log','comments','flags','project_roles','project_tags',
                              'projects','rate_limits','tag_requests','tags','upvotes','users'];
begin
  for r in select tablename from pg_tables
           where schemaname = 'public' and tablename <> all (base_tables) loop
    execute format('drop table if exists public.%I cascade', r.tablename);
  end loop;
end $$;

-- 5. Drop every function that did not exist in 0001..0004 ----------------------
do $$
declare r record;
  base_fns text[] := array['activity_log_suppressed','bump_upvote_count','can_edit_factsheet',
    'can_manage_project','check_rate_limit','comments_before_insert','continue_project','create_project',
    'find_user_for_grant','flags_before_insert','handle_new_user','has_project_role','is_admin',
    'is_client_write','is_project_proposer','is_valid_status_transition','moderate_item',
    'project_roles_log','project_webhook','project_webhook_internal','projects_before_insert',
    'projects_guard_update','projects_log_changes','resolve_flag','set_project_webhook',
    'tag_requests_before_insert','text_array_ok','toggle_upvote','touch_project_on_comment'];
begin
  for r in select p.oid::regprocedure as sig from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
             and p.proname <> all (base_fns) loop
    execute format('drop function if exists %s cascade', r.sig);
  end loop;
end $$;

-- 5b. Indexes added to pre-existing tables
drop index if exists public.activity_log_feed_idx, public.projects_title_trgm_idx, public.users_name_trgm_idx;

-- 6. Drop columns added to pre-existing tables ---------------------------------
alter table public.users drop column if exists search;
alter table public.projects drop column if exists search;
alter table public.users
  drop column if exists handle, drop column if exists headline, drop column if exists bio,
  drop column if exists location, drop column if exists timezone, drop column if exists links,
  drop column if exists availability, drop column if exists availability_hours_week,
  drop column if exists looking_for, drop column if exists is_discoverable,
  drop column if exists onboarding_completed_at, drop column if exists email_digest,
  drop column if exists handle_changed_at, drop column if exists is_moderator,
  drop column if exists trust_level, drop column if exists post_count,
  drop column if exists helpful_received_count, drop column if exists accepted_answer_count,
  drop column if exists contribution_count, drop column if exists skill_labels;
alter table public.flags drop column if exists category;
alter table public.projects
  drop column if exists thread_count, drop column if exists follower_count,
  drop column if exists open_needs_count, drop column if exists member_count,
  drop column if exists update_count, drop column if exists last_update_at;

-- 7. Restore 0004 column privileges on users (email readable again) ------------
grant select (id, email, name, github_username, avatar_url, is_admin, created_at)
  on public.users to authenticated;
grant select (id, name, github_username, avatar_url, is_admin, created_at) on public.users to anon;
grant update (name, avatar_url, github_username) on public.users to authenticated;
grant execute on function public.handle_new_user() to public;
grant execute on function public.touch_project_on_comment() to public;

commit;
