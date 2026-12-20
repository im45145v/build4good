-- 0015_security_fixes.sql
-- Fixes for docs/security/AUDIT.md (SEC-01 .. SEC-20). Idempotent: every statement is create-or-replace,
-- drop-if-exists, guarded by catalog checks, or "if not exists". Migrations 0001-0014 are untouched; functions
-- redefined here are the CURRENT definitions (latest across 0004..0014) plus the change marked [SEC-xx].
--
-- Index:
--   SEC-01  legacy comments: no client INSERT/DELETE any more
--   SEC-02  trust level 1 needs real contribution; stricter, harder-to-brigade auto-hold
--   SEC-03  post edits obey link cap / new-account hold (posts_b_revision)
--   SEC-04  discord webhook URL validated in the database; project_webhook returns only valid values
--   SEC-05  team / role grants become invitations the target must accept (project_invitations)
--   SEC-06  task_done / update_posted credit cannot be self-farmed
--   SEC-07  ai_begin_run: lens whitelist, trust gate, per-user/project cap, stale queue clean-up
--   SEC-08  can_manage_project() requires can_participate(); continue_project standing checks
--   SEC-09  find_user_for_grant no longer an email oracle (email lookup only inside invite_to_project, uniform result)
--   SEC-10  accepted trade-off (documented in docs/security/FIXES.md)
--   SEC-12  hot_threads_mv not selectable by clients; hot_threads() is definer with visibility filters
--   SEC-13  is_admin / is_moderator not readable by anon
--   SEC-14  avatar_url must be https and <= 300 chars
--   SEC-15  project_needs.thread_id must belong to the same project
--   SEC-16  upvotes: participation + rate limit; only established accounts count toward auto-promotion
--   SEC-17  attestations: revoked/rejected rows cannot be deleted by their owner
--   SEC-20  confusable reserved handles, sanction_user day bounds, per-recipient notification cap

-- ============================================================================
-- helpers
-- ============================================================================
create or replace function public._active_team_size(p_project uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.team_members where project_id = p_project and left_at is null;
$$;
revoke execute on function public._active_team_size(uuid) from public, anon, authenticated;

-- ============================================================================
-- SEC-01: the legacy comments table is no longer client-writable. The app writes posts; comments_sync_to_posts
-- (which skips the post guards) is now reachable only by the owner / service role (migrations, backfills).
-- ============================================================================
revoke insert, delete on public.comments from authenticated, anon;
drop policy if exists "users write their own comments" on public.comments;
drop policy if exists "users delete their own comments" on public.comments;

-- ============================================================================
-- SEC-02: trust level 1 = real, visible contribution (was: headline + one self-chosen skill after 24h).
-- ============================================================================
create or replace function public.recompute_trust_level(p_uid uuid)
returns smallint language plpgsql security definer set search_path = public as $$
declare
  u public.users%rowtype;
  v_new smallint;
  v_active boolean;
  v_recent int;
  v_visible_posts int;
  v_threads int;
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
  -- [SEC-02] profile fields (headline, skills) no longer count: only visible posts in >= 2 different threads
  select count(*), count(distinct p.thread_id) into v_visible_posts, v_threads
    from public.posts p
    where p.author_id = p_uid and p.hidden_at is null and p.deleted_at is null;

  v_new := 0;
  if u.created_at <= now() - interval '48 hours' and u.post_count >= 3
     and v_visible_posts >= 3 and v_threads >= 2 then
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

-- [SEC-02] auto-hold: 4 qualified reporters (was 3 trust>=1 accounts older than 3 days). A qualified reporter has
-- trust>=1, an account older than 7 days, >= 3 posts and fewer than 2 dismissed reports in the last 90 days.
create or replace function public.flags_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_n int;
  v_reporter_mod boolean;
  v_project uuid;
  v_author uuid;
begin
  if new.item_type not in ('thread', 'post', 'need', 'update') then
    return null;
  end if;
  select (u.is_moderator or u.is_admin) into v_reporter_mod from public.users u where u.id = new.user_id;
  select count(distinct f.user_id) into v_n
    from public.flags f join public.users u on u.id = f.user_id
    where f.item_type = new.item_type and f.item_id = new.item_id and f.status = 'open'
      and u.trust_level >= 1 and u.created_at < now() - interval '7 days' and u.post_count >= 3
      and (select count(*) from public.flags f2
            where f2.user_id = u.id and f2.status = 'dismissed' and f2.created_at > now() - interval '90 days') < 2;
  if v_n >= 4 or coalesce(v_reporter_mod, false) then
    v_author := public.item_author_id(new.item_type, new.item_id);
    if v_author is not null and public.trust_level_of(v_author) >= 3 then
      return null;
    end if;
    v_project := public.item_project_id(new.item_type, new.item_id);
    if not exists (select 1 from public.moderation_log
                   where item_type = new.item_type and item_id = new.item_id and action = 'auto_hold'
                     and created_at > now() - interval '1 day') then
      perform public._set_hidden(new.item_type, new.item_id, true, 'auto: held after community reports', null);
      insert into public.moderation_log (actor_id, action, item_type, item_id, project_id, reason, meta)
        values (null, 'auto_hold', new.item_type, new.item_id, v_project, 'community reports',
                jsonb_build_object('reporters', v_n, 'category', new.category,
                                   'reporter_ids', (select coalesce(jsonb_agg(f.user_id), '[]'::jsonb) from public.flags f
                                                     where f.item_type = new.item_type and f.item_id = new.item_id
                                                       and f.status = 'open')));
    end if;
  end if;
  return null;
end;
$$;

-- ============================================================================
-- SEC-03: edits obey the same link rules as inserts.
-- (security definer: current_user is the owner here, so "client" is detected with auth.uid()).
-- ============================================================================
create or replace function public.posts_b_revision()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_links int;
  v_old_links int;
  v_protected boolean;
begin
  if new.body is distinct from old.body or new.structured is distinct from old.structured
     or new.lens_discipline_id is distinct from old.lens_discipline_id then
    perform public.check_rate_limit('post_edit', 40, interval '1 hour');   -- definer: invoker triggers cannot call it
    new.body := btrim(regexp_replace(new.body, '[\x00-\x08\x0B\x0C\x0E-\x1F]', '', 'g'));
    if auth.uid() is not null and new.body is distinct from old.body then
      select count(*) into v_links from regexp_matches(new.body, 'https?://', 'gi');
      select count(*) into v_old_links from regexp_matches(old.body, 'https?://', 'gi');
      if v_links > 10 then
        raise exception 'too_many_links' using errcode = 'SP001';
      end if;
      -- [SEC-03] bait-and-switch: an endorsed / accepted post may not gain links
      v_protected := old.helpful_count > 0
                     or exists (select 1 from public.threads t where t.accepted_post_id = old.id);
      if v_protected and v_links > v_old_links then
        raise exception 'too_many_links' using errcode = 'SP001';
      end if;
      if public.trust_level_of(old.author_id) = 0 and v_links > 2 and new.hidden_at is null then
        new.hidden_at := now();
        new.hidden_reason := 'auto: held for review (new account, multiple links)';
      end if;
    end if;
    insert into public.post_revisions (post_id, revision, body, structured, lens_discipline_id, edited_by)
      values (old.id, old.edit_count + 1, old.body, old.structured, old.lens_discipline_id, auth.uid());
    new.edit_count := old.edit_count + 1;
    new.edited_at := now();
  end if;
  return new;
end;
$$;

-- ============================================================================
-- SEC-04: webhook URL validated in the database.
-- ============================================================================
update public.projects set discord_webhook_url = null
 where discord_webhook_url is not null
   and discord_webhook_url !~* '^https://(canary\.|ptb\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'projects_webhook_ok' and conrelid = 'public.projects'::regclass) then
    alter table public.projects add constraint projects_webhook_ok check (
      discord_webhook_url is null or (length(discord_webhook_url) <= 200 and discord_webhook_url ~*
        '^https://(canary\.|ptb\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$'));
  end if;
end $$;

create or replace function public.set_project_webhook(p_project_id uuid, p_url text)
returns void language plpgsql security definer set search_path = public as $$
declare v_url text := nullif(btrim(p_url), '');
begin
  if auth.uid() is null or not public.can_manage_project(p_project_id) then
    raise exception 'not allowed to manage this project' using errcode = '42501';
  end if;
  if v_url is not null and (length(v_url) > 200 or v_url !~*
      '^https://(canary\.|ptb\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$') then
    raise exception 'invalid_webhook' using errcode = 'WH001';
  end if;
  update public.projects set discord_webhook_url = v_url where id = p_project_id;
  insert into public.activity_log (project_id, actor_id, action, meta)
    values (p_project_id, auth.uid(), 'webhook_updated',
            jsonb_build_object('field', 'discord_webhook_url', 'set', v_url is not null));
end;
$$;

-- ============================================================================
-- SEC-08: standing. can_manage_project() now also requires can_participate(), which closes every management RPC
-- and RLS policy at once (add/remove team members, webhook, offers, needs, milestones, tasks, credits, thread state).
-- ============================================================================
create or replace function public.can_manage_project(p_project_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (public.is_project_proposer(p_project_id)
          or public.has_project_role(p_project_id, 'maintainer')
          or public.is_admin())
     and public.can_participate();
$$;

create or replace function public.continue_project(p_project_id uuid)
returns void language plpgsql security definer set search_path = public as $$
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
  -- [SEC-08] suspended / muted accounts cannot take over ideas
  if not public.can_participate() then
    raise exception 'participation_restricted' using errcode = '42501';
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
    -- [SEC-08] community take-over needs an established account
    if public.trust_level_of(v_uid) < 1 then
      raise exception 'not_established_yet' using errcode = 'TR001';
    end if;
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

-- ============================================================================
-- SEC-05: consent. Clients can no longer insert project_roles directly (that also created team_members rows through
-- project_roles_sync_team) and add_team_member no longer force-adds anybody. Everything goes through invitations.
-- ============================================================================
-- The only client INSERT left is create_project() (an invoker function) registering the proposer as maintainer of
-- their own brand-new idea. Granting a role to anyone else goes through invite_to_project / respond_to_project_invitation.
drop policy if exists "managers grant project roles" on public.project_roles;
drop policy if exists "proposers register themselves as maintainer" on public.project_roles;
create policy "proposers register themselves as maintainer" on public.project_roles
  for insert to authenticated
  with check (user_id = (select auth.uid()) and granted_by = (select auth.uid()) and role = 'maintainer'
              and public.is_project_proposer(project_id) and public.can_participate());

create table if not exists public.project_invitations (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects(id) on delete cascade,
  user_id       uuid not null references public.users(id) on delete cascade,
  invited_by    uuid references public.users(id) on delete set null,
  kind          text not null check (kind in ('member', 'maintainer', 'fact_editor')),
  role_label    varchar(60) not null default 'Contributor',
  discipline_id smallint references public.disciplines(id) on delete set null,
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'revoked')),
  created_at    timestamptz not null default now(),
  decided_at    timestamptz
);
create unique index if not exists project_invitations_pending_uq
  on public.project_invitations (project_id, user_id, kind) where status = 'pending';
create index if not exists project_invitations_user_idx
  on public.project_invitations (user_id, created_at desc) where status = 'pending';
alter table public.project_invitations enable row level security;
drop policy if exists "invitees and managers read invitations" on public.project_invitations;
create policy "invitees and managers read invitations" on public.project_invitations
  for select to authenticated
  using (user_id = (select auth.uid()) or public.can_manage_project(project_id) or (select public.is_moderator()));
revoke all on public.project_invitations from anon, authenticated;
grant select on public.project_invitations to authenticated;

-- internal: create (or silently skip) an invitation. Never raises for target-specific reasons so callers stay uniform.
create or replace function public._create_invitation(p_project uuid, p_target uuid, p_kind text, p_label text, p_disc smallint)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_label text;
begin
  if p_target is null or p_target = auth.uid() then return; end if;
  if p_kind = 'member' and public.is_team_member(p_project, p_target) then return; end if;
  if p_kind <> 'member' and exists (select 1 from public.project_roles r
                                    where r.project_id = p_project and r.user_id = p_target and r.role = p_kind) then
    return;
  end if;
  -- declined recently, or inbox already full of pending invitations: stay quiet
  if exists (select 1 from public.project_invitations i where i.project_id = p_project and i.user_id = p_target
             and i.status = 'declined' and i.decided_at > now() - interval '30 days') then return; end if;
  if (select count(*) from public.project_invitations i where i.user_id = p_target and i.status = 'pending') >= 20 then return; end if;
  v_label := left(coalesce(nullif(btrim(regexp_replace(coalesce(p_label, ''), '[\x00-\x1F\x7F]', '', 'g')), ''),
                           case p_kind when 'maintainer' then 'Maintainer' when 'fact_editor' then 'Fact editor' else 'Contributor' end), 60);
  insert into public.project_invitations (project_id, user_id, invited_by, kind, role_label, discipline_id)
    values (p_project, p_target, auth.uid(), p_kind, v_label, p_disc)
    on conflict (project_id, user_id, kind) where status = 'pending' do nothing
    returning id into v_id;
  if v_id is not null then
    -- no free text in the notification payload (SEC-05)
    perform public.notify(p_target, 'team_joined', auth.uid(), p_project, null, null, null,
                          jsonb_build_object('invited', true, 'invite_id', v_id, 'kind', p_kind), 'invite:' || v_id::text);
  end if;
end;
$$;
revoke execute on function public._create_invitation(uuid, uuid, text, text, smallint) from public, anon, authenticated;

-- Same signature as before (UI compatible) but creates a pending invitation instead of adding the user.
create or replace function public.add_team_member(p_project_id uuid, p_user_id uuid, p_role_label text default 'Contributor', p_discipline_slug text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_disc smallint;
begin
  if auth.uid() is null or not public.can_manage_project(p_project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.users where id = p_user_id) then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  perform public.check_rate_limit_scaled('add_member', 10, interval '1 day');
  select id into v_disc from public.disciplines where slug = p_discipline_slug;
  perform public._create_invitation(p_project_id, p_user_id, 'member', p_role_label, v_disc);
end;
$$;

-- Lookup by exact email or GitHub username and invite. ALWAYS returns void with no error for "no such user", so the
-- response is not an account / email oracle. Email lookup needs an established account (trust >= 1).  [SEC-09]
create or replace function public.invite_to_project(p_project_id uuid, p_identifier text, p_kind text default 'member',
                                                    p_role_label text default null, p_discipline_slug text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ident text := lower(btrim(coalesce(p_identifier, '')));
  v_target uuid;
  v_disc smallint;
begin
  if auth.uid() is null or not public.can_manage_project(p_project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_kind not in ('member', 'maintainer', 'fact_editor') then
    raise exception 'invalid_invitation' using errcode = '22023';
  end if;
  perform public.check_rate_limit_scaled('invite_lookup', 10, interval '1 day');
  if v_ident = '' or char_length(v_ident) > 254 then return; end if;

  if position('@' in v_ident) > 1 then
    if public.trust_level_of(auth.uid()) >= 1 or public.is_admin() then
      select u.id into v_target from public.users u where lower(u.email) = v_ident limit 1;
    end if;
  else
    select u.id into v_target from public.users u where lower(u.github_username) = ltrim(v_ident, '@') limit 1;
  end if;
  if v_target is null then return; end if;
  select id into v_disc from public.disciplines where slug = p_discipline_slug;
  perform public._create_invitation(p_project_id, v_target, p_kind, p_role_label, v_disc);
end;
$$;

create or replace function public.respond_to_project_invitation(p_invite_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  i public.project_invitations%rowtype;
  v_prev text;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  select * into i from public.project_invitations where id = p_invite_id for update;
  if not found or i.user_id <> auth.uid() then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if not public.can_participate() then
    raise exception 'participation_restricted' using errcode = '42501';
  end if;
  if i.status <> 'pending' or i.created_at < now() - interval '30 days' then
    raise exception 'invitation_closed' using errcode = 'IV001';
  end if;
  if not p_accept then
    update public.project_invitations set status = 'declined', decided_at = now() where id = i.id;
    return;
  end if;
  -- the inviter must still hold management rights
  if not (exists (select 1 from public.projects p where p.id = i.project_id and p.proposer_id = i.invited_by)
          or exists (select 1 from public.project_roles r where r.project_id = i.project_id
                     and r.user_id = i.invited_by and r.role = 'maintainer')) then
    update public.project_invitations set status = 'revoked', decided_at = now() where id = i.id;
    raise exception 'invitation_closed' using errcode = 'IV001';
  end if;
  if (select status from public.projects where id = i.project_id) = 'archived' then
    raise exception 'project_archived' using errcode = '22023';
  end if;

  v_prev := coalesce(current_setting('app.skip_notifications', true), '');
  perform set_config('app.skip_notifications', 'on', true);
  insert into public.team_members (project_id, user_id, role_label, discipline_id, added_by, joined_at)
    values (i.project_id, i.user_id, i.role_label, i.discipline_id, i.invited_by, now())
    on conflict (project_id, user_id) do update
      set left_at = null,
          role_label = case when public.team_members.left_at is not null then excluded.role_label else public.team_members.role_label end,
          discipline_id = coalesce(excluded.discipline_id, public.team_members.discipline_id);
  if i.kind in ('maintainer', 'fact_editor') then
    insert into public.project_roles (project_id, user_id, granted_by, role)
      values (i.project_id, i.user_id, i.invited_by, i.kind)
      on conflict (project_id, user_id, role) do nothing;
  end if;
  perform set_config('app.skip_notifications', v_prev, true);
  update public.project_invitations set status = 'accepted', decided_at = now() where id = i.id;
end;
$$;

create or replace function public.revoke_project_invitation(p_invite_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare i public.project_invitations%rowtype;
begin
  select * into i from public.project_invitations where id = p_invite_id for update;
  if not found or auth.uid() is null or not public.can_manage_project(i.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.project_invitations set status = 'revoked', decided_at = now() where id = i.id and status = 'pending';
end;
$$;

grant execute on function public.invite_to_project(uuid, text, text, text, text) to authenticated;
grant execute on function public.respond_to_project_invitation(uuid, boolean) to authenticated;
grant execute on function public.revoke_project_invitation(uuid) to authenticated;
revoke execute on function public.invite_to_project(uuid, text, text, text, text) from public, anon;
revoke execute on function public.respond_to_project_invitation(uuid, boolean) from public, anon;
revoke execute on function public.revoke_project_invitation(uuid) from public, anon;

-- ============================================================================
-- SEC-09: find_user_for_grant keeps its name for compatibility but is GitHub-username only (public data), needs
-- trust >= 1 and returns id/name only. Email lookups exist only inside invite_to_project (uniform response).
-- ============================================================================
create or replace function public.find_user_for_grant(p_identifier text)
returns table(id uuid, name text, github_username text)
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ident text := lower(btrim(coalesce(p_identifier, '')));
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if not (public.is_admin()
          or exists (select 1 from public.projects p where p.proposer_id = v_uid)
          or exists (select 1 from public.project_roles r where r.user_id = v_uid and r.role = 'maintainer')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if public.trust_level_of(v_uid) < 1 and not public.is_admin() then
    raise exception 'not_established_yet' using errcode = 'TR001';
  end if;
  if v_ident = '' or char_length(v_ident) > 39 or position('@' in ltrim(v_ident, '@')) > 0 then
    return;
  end if;
  perform public.check_rate_limit('find_user', 10, interval '1 day');
  return query
    select u.id, u.name, u.github_username
    from public.users u
    where lower(u.github_username) = ltrim(v_ident, '@') and u.is_discoverable
    limit 1;
end;
$$;

-- ============================================================================
-- SEC-06: credit that cannot be farmed alone.
-- task_done counts only when the task was created by someone other than the assignee, the project has at least two
-- active members and the assignee has < 5 task credits in the project today. update_posted counts only on projects
-- with >= 2 members and at most once per author/project per 7 days.
-- ============================================================================
create or replace function public.ledger_on_task()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    if new.assignee_id is not null
       and new.created_by is distinct from new.assignee_id
       and public._active_team_size(new.project_id) >= 2
       and (select count(*) from public.contributions c
             where c.user_id = new.assignee_id and c.project_id = new.project_id and c.kind = 'task_done'
               and c.revoked_at is null and c.created_at > now() - interval '1 day') < 5 then
      perform public.ledger_credit(new.project_id, new.assignee_id, 'task_done', new.id,
                                   new.discipline_id, 2::smallint, left(new.title, 280));
    end if;
    if not public.activity_log_suppressed() then
      insert into public.activity_log (project_id, actor_id, action, meta)
        values (new.project_id, auth.uid(), 'task_done',
                jsonb_build_object('task_id', new.id, 'assignee_id', new.assignee_id));
    end if;
  elsif old.status = 'done' and new.status is distinct from 'done' then
    perform public.ledger_revoke('task_done', new.id);
  end if;
  return null;
end;
$$;

create or replace function public.project_updates_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.projects
      set update_count = update_count + 1, last_update_at = new.created_at,
          updated_at = greatest(updated_at, new.created_at)
      where id = new.project_id;
    if public._active_team_size(new.project_id) >= 2
       and not exists (select 1 from public.contributions c
                        where c.user_id = new.author_id and c.project_id = new.project_id and c.kind = 'update_posted'
                          and c.revoked_at is null and c.created_at > now() - interval '7 days') then
      perform public.ledger_credit(new.project_id, new.author_id, 'update_posted', new.id, null, 1::smallint,
                                   left(new.title, 280));
    end if;
    if not public.activity_log_suppressed() and new.hidden_at is null then
      insert into public.activity_log (project_id, actor_id, action, meta)
        values (new.project_id, new.author_id, 'update_posted',
                jsonb_build_object('update_id', new.id, 'kind', new.kind));
    end if;
  else
    update public.projects set update_count = greatest(update_count - 1, 0) where id = old.project_id;
    perform public.ledger_revoke('update_posted', old.id);
  end if;
  return null;
end;
$$;

-- ============================================================================
-- SEC-07: ai_begin_run
-- ============================================================================
create or replace function public.ai_begin_run(p_project_id uuid, p_kind text, p_lenses text[], p_prompt_version text default 'v1')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_set public.ai_settings%rowtype;
  v_proj public.projects%rowtype;
  v_run uuid;
  v_children jsonb := '[]'::jsonb;
  v_lens text;
  v_child uuid;
  v_mgr boolean;
  v_today timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if not public.can_participate() then
    raise exception 'participation_restricted' using errcode = '42501';
  end if;
  if p_kind not in ('lens', 'incubation') or coalesce(cardinality(p_lenses), 0) = 0
     or cardinality(p_lenses) > 10 or (p_kind = 'lens' and cardinality(p_lenses) <> 1) then
    raise exception 'invalid_run' using errcode = '22023';
  end if;
  -- [SEC-07] lens whitelist (mirrors LENS_IDS in lib/ai/schemas.ts) and no duplicates
  if not (p_lenses <@ array['idea_sharpener','feasibility','devils_advocate','legal_scout','impact_analyst',
                            'team_builder','architect','accessibility_inclusion','funding_scout','summarizer']::text[])
     or (select count(distinct l) from unnest(p_lenses) l) <> cardinality(p_lenses) then
    raise exception 'invalid_run' using errcode = '22023';
  end if;
  select * into v_set from public.ai_settings where id;
  if not found or not v_set.enabled then
    raise exception 'ai_paused' using errcode = 'AI001';
  end if;
  select * into v_proj from public.projects where id = p_project_id;
  if not found or (v_proj.hidden_at is not null and not public.is_admin() and v_proj.proposer_id is distinct from v_uid) then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if v_proj.status = 'archived' then
    raise exception 'project_archived' using errcode = '22023';
  end if;
  if not v_proj.ai_enabled then
    raise exception 'ai_not_enabled' using errcode = 'AI002';
  end if;
  v_mgr := public.can_manage_project(p_project_id);
  if p_kind = 'incubation' and not v_mgr then
    raise exception 'only managers can incubate' using errcode = '42501';
  end if;
  -- [SEC-07] non-managers need an established account
  if not v_mgr and public.trust_level_of(v_uid) < 1 then
    raise exception 'not_established_yet' using errcode = 'TR001';
  end if;
  -- [SEC-07] runs that never started (worker died / direct RPC abuse) stop holding the lock and the quota
  update public.ai_runs set status = 'cancelled', error_code = 'stale_queue', finished_at = now()
    where project_id = p_project_id and status = 'queued' and created_at < now() - interval '10 minutes';
  if exists (select 1 from public.ai_runs
             where project_id = p_project_id and parent_run_id is null
               and status in ('queued', 'running') and created_at > now() - interval '3 minutes') then
    raise exception 'ai_busy' using errcode = 'AI004';
  end if;
  if (select coalesce(sum(neurons_est), 0) from public.ai_runs where created_at >= v_today) >= v_set.daily_neuron_budget then
    raise exception 'ai_budget_used' using errcode = 'AI003';
  end if;
  if (select count(*) from public.ai_runs
      where project_id = p_project_id and parent_run_id is null and created_at > now() - interval '1 day'
        and coalesce(error_code, '') <> 'stale_queue')
     >= v_set.per_project_daily_runs then
    raise exception 'rate_limited' using errcode = 'RL001';
  end if;
  -- [SEC-07] one participant cannot burn the whole project quota
  if not v_mgr and (select count(*) from public.ai_runs
                     where project_id = p_project_id and parent_run_id is null and triggered_by = v_uid
                       and created_at > now() - interval '1 day' and coalesce(error_code, '') <> 'stale_queue') >= 2 then
    raise exception 'rate_limited' using errcode = 'RL001';
  end if;
  perform public.check_rate_limit('ai_run', v_set.per_user_daily_runs, interval '1 day');
  if p_kind = 'incubation' then
    perform public.check_rate_limit('ai_incubation', v_set.per_user_daily_incubations, interval '1 day');
  end if;

  insert into public.ai_runs (project_id, triggered_by, kind, lens, prompt_version, status)
    values (p_project_id, v_uid, p_kind, case when p_kind = 'lens' then p_lenses[1] end, p_prompt_version, 'queued')
    returning id into v_run;
  if p_kind = 'incubation' then
    foreach v_lens in array p_lenses loop
      insert into public.ai_runs (project_id, parent_run_id, triggered_by, kind, lens, prompt_version, status)
        values (p_project_id, v_run, v_uid, 'lens', v_lens, p_prompt_version, 'queued')
        returning id into v_child;
      v_children := v_children || jsonb_build_object('lens', v_lens, 'id', v_child);
    end loop;
  end if;
  return jsonb_build_object('run_id', v_run, 'children', v_children);
end;
$$;

-- ============================================================================
-- SEC-10: ACCEPTED (documented). users rows stay publicly readable (profile pages, author chips on every post and
-- the PostgREST embeds all depend on it); is_discoverable keeps governing search / matching / member lists.
-- Sensitive profile fields are optional and the settings page warns members. See docs/security/FIXES.md.
-- SEC-13: privileged-account flags are no longer public.
-- ============================================================================
revoke select (is_admin, is_moderator) on public.users from anon;

-- ============================================================================
-- SEC-12: matview is internal; hot_threads() is the only reader and applies visibility rules itself.
-- ============================================================================
revoke select on public.hot_threads_mv from anon, authenticated;
create or replace function public.hot_threads(p_limit integer default 20)
returns table(thread_id uuid, project_id uuid, project_slug text, title text, type text, reply_count integer,
              last_post_at timestamptz, score double precision)
language sql stable security definer set search_path = public as $$
  select t.id, t.project_id, p.slug, t.title, t.type, t.reply_count, t.last_post_at, h.score
  from public.hot_threads_mv h
  join public.threads t on t.id = h.thread_id
  join public.projects p on p.id = t.project_id
  where t.hidden_at is null and t.deleted_at is null and public.can_see_project(t.project_id)
  order by h.score desc
  limit least(greatest(p_limit, 1), 50);
$$;

-- ============================================================================
-- SEC-14: avatar_url. A trigger (not a CHECK) so provider-supplied OAuth avatars that do not fit are dropped instead of
-- breaking sign-up; client edits that do not fit are rejected.
-- ============================================================================
update public.users set avatar_url = null
 where avatar_url is not null and not (avatar_url ~* '^https://[^[:space:]]+$' and length(avatar_url) <= 300);
create or replace function public.users_avatar_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.avatar_url is not null and not (new.avatar_url ~* '^https://[^[:space:]]+$' and length(new.avatar_url) <= 300) then
    if public.is_client_write() then
      raise exception 'invalid_avatar' using errcode = '22023';
    end if;
    new.avatar_url := null;
  end if;
  return new;
end;
$$;
drop trigger if exists users_avatar_guard on public.users;
create trigger users_avatar_guard before insert or update of avatar_url on public.users
  for each row execute function public.users_avatar_guard();

-- ============================================================================
-- SEC-15: a need can only link to a thread of its own project.
-- ============================================================================
create or replace function public.needs_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.project_needs
      where project_id = new.project_id and status = 'open') >= 12 then
    raise exception 'too_many_open_needs' using errcode = '22023';
  end if;
  if (select status from public.projects where id = new.project_id) = 'archived' then
    raise exception 'project_archived' using errcode = '22023';
  end if;
  if new.thread_id is not null and not exists (select 1 from public.threads t
                                                where t.id = new.thread_id and t.project_id = new.project_id) then
    raise exception 'thread_other_project' using errcode = '22023';
  end if;
  perform public.check_rate_limit_scaled('need', 6, interval '1 day');
  new.filled_count := 0;
  new.offer_count := 0;
  new.status := 'open';
  return new;
end;
$$;

create or replace function public.needs_guard_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.is_client_write() then
    if new.project_id is distinct from old.project_id or new.created_by is distinct from old.created_by then
      raise exception 'immutable' using errcode = '42501';
    end if;
    -- [SEC-15]
    if new.thread_id is distinct from old.thread_id and new.thread_id is not null
       and not exists (select 1 from public.threads t where t.id = new.thread_id and t.project_id = old.project_id) then
      raise exception 'thread_other_project' using errcode = '22023';
    end if;
    if new.status is distinct from old.status then
      if new.status = 'filled' then
        raise exception 'need status is derived from accepted offers' using errcode = '22023';
      end if;
      if new.status = 'open' and new.slots <= old.filled_count then
        raise exception 'need_is_full' using errcode = '22023';
      end if;
      new.closed_at := case when new.status = 'closed' then now() else null end;
    end if;
    if new.slots < old.filled_count then
      raise exception 'slots_below_filled' using errcode = '22023';
    end if;
    -- raising slots on a filled need re-opens it; lowering them to the filled count fills it
    if old.status = 'filled' and new.status = 'filled' and new.slots > old.filled_count then
      new.status := 'open';
    elsif new.status = 'open' and new.slots = old.filled_count then
      new.status := 'filled';
    end if;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- ============================================================================
-- SEC-16: upvotes. toggle_upvote becomes definer (so it can rate-limit), re-implements the visibility check that RLS
-- gave it as invoker, and requires participation. Only upvotes from established accounts (trust >= 1, > 3 days old)
-- count toward auto-promotion; the displayed upvote_count is unchanged.
-- ============================================================================
create or replace function public.toggle_upvote(p_project_id uuid)
returns table(upvoted boolean, count integer, promoted boolean)
language plpgsql security definer set search_path = public as $$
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
  if not public.can_participate() then
    raise exception 'participation_restricted' using errcode = '42501';
  end if;
  if not public.can_see_project(p_project_id) then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  perform public.check_rate_limit('upvote', 60, interval '1 hour');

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

create or replace function public.bump_upvote_count()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_count int;
  v_status text;
  v_qualified int;
  v_prev text;
begin
  if tg_op = 'INSERT' then
    update public.projects
      set upvote_count = upvote_count + 1
      where id = new.project_id
      returning upvote_count, status into v_count, v_status;

    select count(*) into v_qualified
      from public.upvotes uv join public.users u on u.id = uv.user_id
      where uv.project_id = new.project_id and u.trust_level >= 1 and u.created_at < now() - interval '3 days';

    if v_status = 'idea' and v_qualified >= 3 then
      v_prev := coalesce(current_setting('app.skip_activity_log', true), '');
      perform set_config('app.skip_activity_log', 'on', true);
      update public.projects
        set status = 'needs-repo', updated_at = now()
        where id = new.project_id and status = 'idea';
      perform set_config('app.skip_activity_log', v_prev, true);

      insert into public.activity_log (project_id, actor_id, action, meta)
        values (new.project_id, null, 'auto_promoted',
                jsonb_build_object('old_status', 'idea', 'new_status', 'needs-repo',
                                   'upvotes', v_count, 'qualified_upvotes', v_qualified, 'threshold', 3));
    end if;
  elsif tg_op = 'DELETE' then
    update public.projects
      set upvote_count = greatest(upvote_count - 1, 0)
      where id = old.project_id;
  end if;
  return null;
end;
$$;

-- ============================================================================
-- SEC-17: revoked / rejected attestations keep their evidence; owners may only delete live ones.
-- ============================================================================
drop policy if exists "members remove their own credentials" on public.attestations;
create policy "members remove their own credentials" on public.attestations
  for delete to authenticated
  using (user_id = (select auth.uid()) and status in ('self_declared', 'pending_verification', 'verified'));

-- ============================================================================
-- SEC-20: misc
-- ============================================================================
-- (a) reserved handles also match look-alikes (adm1n, m0derator, support_, st-aff ...)
create or replace function public.users_guard_profile()
returns trigger language plpgsql set search_path = public as $$
declare
  v_flat text;
  v_flat_i text;
begin
  if not public.is_client_write() then
    return new;
  end if;
  if new.handle is distinct from old.handle then
    v_flat   := translate(replace(replace(lower(new.handle), '_', ''), '-', ''), '013457@$', 'oleastas');
    v_flat_i := translate(replace(replace(lower(new.handle), '_', ''), '-', ''), '013457@$', 'oieastas');
    if new.handle = any (array['admin','administrator','root','system','support','help','moderator',
        'mod','staff','official','null','undefined','api','me','you','anonymous','build4good','b4g',
        'settings','login','logout','signup','new','edit','search','feed','people','projects','needs'])
       or v_flat = any (array['admin','administrator','root','system','support','moderator','staff','official',
                              'anonymous','build4good','moderation'])
       or v_flat_i = any (array['admin','administrator','root','system','support','moderator','staff','official',
                                'anonymous','build4good','moderation']) then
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

-- (b) sanction_user: bounded duration
create or replace function public.sanction_user(p_user_id uuid, p_kind text, p_days integer, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_target public.users%rowtype;
begin
  if auth.uid() is null or not public.is_moderator() then
    raise exception 'moderators only' using errcode = '42501';
  end if;
  if p_kind not in ('warning', 'mute', 'suspend') then
    raise exception 'invalid sanction' using errcode = '22023';
  end if;
  if p_days is not null and (p_days < 1 or p_days > 365) then
    raise exception 'invalid sanction' using errcode = '22023';
  end if;
  select * into v_target from public.users where id = p_user_id;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if p_user_id = auth.uid() or ((v_target.is_admin or v_target.is_moderator) and not public.is_admin()) then
    raise exception 'cannot sanction this user' using errcode = '42501';
  end if;
  insert into public.user_sanctions (user_id, kind, reason, ends_at, created_by)
    values (p_user_id, p_kind, btrim(p_reason),
            case when p_days is null then null else now() + make_interval(days => p_days) end, auth.uid())
    returning id into v_id;
  insert into public.moderation_log (actor_id, action, item_type, item_id, reason, meta)
    values (auth.uid(), 'sanction_' || p_kind, 'user', p_user_id, left(btrim(p_reason), 1000),
            jsonb_build_object('days', p_days, 'sanction_id', v_id));
  perform public.recompute_trust_level(p_user_id);
  return v_id;
end;
$$;

-- (c) notify(): per-recipient cap (60 notifications per hour; moderation notices are exempt)
create or replace function public.notify(p_user uuid, p_type text, p_actor uuid, p_project uuid default null,
  p_thread uuid default null, p_post uuid default null, p_need uuid default null, p_data jsonb default '{}',
  p_dedupe text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_user is not distinct from p_actor
     or coalesce(current_setting('app.skip_notifications', true), '') = 'on' then
    return;
  end if;
  if exists (select 1 from public.notification_prefs np
             where np.user_id = p_user and np.type = p_type and not np.in_app) then
    return;
  end if;
  if p_type <> 'moderation' and (select count(*) from public.notifications n
                                  where n.user_id = p_user and n.created_at > now() - interval '1 hour') >= 60 then
    return;
  end if;
  insert into public.notifications (user_id, type, actor_id, project_id, thread_id, post_id, need_id, data, dedupe_key)
    values (p_user, p_type, p_actor, p_project, p_thread, p_post, p_need, coalesce(p_data, '{}'), p_dedupe)
    on conflict (user_id, dedupe_key) where read_at is null and dedupe_key is not null
    do update set count = public.notifications.count + 1,
                  actor_id = excluded.actor_id,
                  post_id = coalesce(excluded.post_id, public.notifications.post_id),
                  data = excluded.data,
                  updated_at = now();
end;
$$;
revoke execute on function public.notify(uuid, text, uuid, uuid, uuid, uuid, uuid, jsonb, text) from public, anon, authenticated;
