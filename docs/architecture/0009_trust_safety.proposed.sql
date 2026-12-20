-- 0009 (proposed): trust & safety. Endorsements, professional attestations,
-- reporting for the new content types, moderator tooling, sanctions RPCs,
-- email privacy.
--
-- Depends on 0005..0008. Re-runnable.
--
-- !! Contains two deliberately BREAKING privacy changes (section 8). The app
-- !! must stop selecting users.email from client roles in the same release
-- !! (app/admin/flags and app/admin/tags do today) - see DATA_MODEL.md section 10.

-- ---------------------------------------------------------------------------
-- 1. Item helpers shared by reporting and moderation
-- ---------------------------------------------------------------------------

create or replace function public.item_project_id(p_type text, p_id uuid)
returns uuid
language sql stable security definer set search_path = public
as $$
  select case p_type
    when 'project' then (select id from public.projects where id = p_id)
    when 'comment' then (select project_id from public.comments where id = p_id)
    when 'thread'  then (select project_id from public.threads where id = p_id)
    when 'post'    then (select project_id from public.posts where id = p_id)
    when 'need'    then (select project_id from public.project_needs where id = p_id)
    when 'update'  then (select project_id from public.project_updates where id = p_id)
    when 'task'    then (select project_id from public.tasks where id = p_id)
    else null
  end;
$$;
revoke execute on function public.item_project_id(text, uuid) from public, anon, authenticated;

create or replace function public.item_author_id(p_type text, p_id uuid)
returns uuid
language sql stable security definer set search_path = public
as $$
  select case p_type
    when 'project' then (select proposer_id from public.projects where id = p_id)
    when 'comment' then (select user_id from public.comments where id = p_id)
    when 'thread'  then (select author_id from public.threads where id = p_id)
    when 'post'    then (select author_id from public.posts where id = p_id)
    when 'need'    then (select created_by from public.project_needs where id = p_id)
    when 'update'  then (select author_id from public.project_updates where id = p_id)
    when 'task'    then (select created_by from public.tasks where id = p_id)
    when 'user'    then p_id
    else null
  end;
$$;
revoke execute on function public.item_author_id(text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Moderation log (project-less events included, e.g. user sanctions)
-- ---------------------------------------------------------------------------

create table if not exists public.moderation_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.users(id) on delete set null,   -- null = system (auto-hold)
  action text not null,
  item_type text,
  item_id uuid,
  project_id uuid references public.projects(id) on delete set null,
  reason text check (reason is null or char_length(reason) <= 1000),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists moderation_log_item_idx on public.moderation_log (item_type, item_id);
create index if not exists moderation_log_created_idx on public.moderation_log (created_at desc);
alter table public.moderation_log enable row level security;
drop policy if exists "moderators read the moderation log" on public.moderation_log;
create policy "moderators read the moderation log" on public.moderation_log
  for select to authenticated using ((select public.is_moderator()));
revoke all on public.moderation_log from anon, authenticated;
grant select on public.moderation_log to authenticated;
grant all on public.moderation_log to service_role;

-- ---------------------------------------------------------------------------
-- 3. Reporting (flags) for the new content types
-- ---------------------------------------------------------------------------

alter table public.flags
  drop constraint if exists flags_item_type_check,
  add constraint flags_item_type_check
    check (item_type in ('project', 'comment', 'thread', 'post', 'need', 'update', 'user')),
  add column if not exists category text not null default 'other',
  drop constraint if exists flags_category_check,
  add constraint flags_category_check
    check (category in ('spam', 'harassment', 'misinformation', 'unsafe_advice', 'false_credentials',
                        'impersonation', 'off_topic', 'ip_violation', 'privacy', 'other'));
create index if not exists flags_item_idx on public.flags (item_type, item_id) where status = 'open';
grant insert (category) on public.flags to authenticated;

drop policy if exists "reporters and admins read flags" on public.flags;
drop policy if exists "reporters and moderators read flags" on public.flags;
create policy "reporters and moderators read flags" on public.flags
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_moderator()));

create or replace function public.flags_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare v_exists boolean;
begin
  if auth.uid() is not null and not public.can_participate() then
    raise exception 'participation_restricted' using errcode = '42501';
  end if;
  v_exists := case new.item_type
    when 'project' then exists (select 1 from public.projects where id = new.item_id)
    when 'comment' then exists (select 1 from public.comments where id = new.item_id)
    when 'thread'  then exists (select 1 from public.threads where id = new.item_id)
    when 'post'    then exists (select 1 from public.posts where id = new.item_id)
    when 'need'    then exists (select 1 from public.project_needs where id = new.item_id)
    when 'update'  then exists (select 1 from public.project_updates where id = new.item_id)
    when 'user'    then exists (select 1 from public.users where id = new.item_id)
    else false
  end;
  if not v_exists then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if new.item_type = 'user' and new.item_id = new.user_id then
    raise exception 'cannot_report_self' using errcode = '22023';
  end if;
  perform public.check_rate_limit('flag', 20, interval '1 hour');
  return new;
end;
$$;

-- Internal: set / clear hidden_at on any supported item. Returns the project id.
create or replace function public._set_hidden(p_type text, p_id uuid, p_hide boolean, p_reason text, p_by uuid)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_at timestamptz := case when p_hide then now() else null end;
  v_reason text := case when p_hide then nullif(left(btrim(coalesce(p_reason, '')), 500), '') else null end;
  v_by uuid := case when p_hide then p_by else null end;
  v_project uuid;
  v_is_op boolean;
  v_thread uuid;
begin
  if p_type = 'project' then
    update public.projects set hidden_at = v_at, hidden_reason = v_reason where id = p_id returning id into v_project;
  elsif p_type = 'comment' then
    update public.comments set hidden_at = v_at, hidden_reason = v_reason where id = p_id returning project_id into v_project;
  elsif p_type = 'thread' then
    update public.threads set hidden_at = v_at, hidden_reason = v_reason, hidden_by = v_by
      where id = p_id returning project_id into v_project;
  elsif p_type = 'post' then
    update public.posts set hidden_at = v_at, hidden_reason = v_reason, hidden_by = v_by
      where id = p_id returning project_id, is_op, thread_id into v_project, v_is_op, v_thread;
    if v_is_op then      -- hiding the opening post hides the thread
      update public.threads set hidden_at = v_at, hidden_reason = v_reason, hidden_by = v_by where id = v_thread;
    end if;
  elsif p_type = 'need' then
    update public.project_needs set hidden_at = v_at, hidden_reason = v_reason, hidden_by = v_by
      where id = p_id returning project_id into v_project;
  elsif p_type = 'update' then
    update public.project_updates set hidden_at = v_at, hidden_reason = v_reason, hidden_by = v_by
      where id = p_id returning project_id into v_project;
  elsif p_type = 'task' then
    update public.tasks set hidden_at = v_at, hidden_reason = v_reason, hidden_by = v_by
      where id = p_id returning project_id into v_project;
  else
    raise exception 'invalid item type' using errcode = '22023';
  end if;
  if v_project is null then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  return v_project;
end;
$$;
revoke execute on function public._set_hidden(text, uuid, boolean, text, uuid) from public, anon, authenticated;

-- Replaces 0004's admin-only version. Same signature, so grants carry over.
--   * project            : admins only (as before)
--   * comment            : moderators
--   * thread/post/need/update/task : moderators, OR the project's managers for
--     their own project (managers can hide; only moderators can unhide an item
--     a moderator hid - managers can only restore what they hid themselves).
create or replace function public.moderate_item(
  p_item_type text, p_item_id uuid, p_hide boolean, p_reason text default null
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_project uuid;
  v_mod boolean := public.is_moderator();
  v_hidden_by uuid;
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
begin
  if v_uid is null then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_item_type not in ('project', 'comment', 'thread', 'post', 'need', 'update', 'task') then
    raise exception 'invalid item type' using errcode = '22023';
  end if;
  if p_item_type = 'project' and not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  v_project := public.item_project_id(p_item_type, p_item_id);
  if v_project is null then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;

  if not v_mod then
    if p_item_type = 'comment' or not public.can_manage_project(v_project) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    if not p_hide then
      v_hidden_by := case p_item_type
        when 'thread' then (select hidden_by from public.threads where id = p_item_id)
        when 'post'   then (select hidden_by from public.posts where id = p_item_id)
        when 'need'   then (select hidden_by from public.project_needs where id = p_item_id)
        when 'update' then (select hidden_by from public.project_updates where id = p_item_id)
        when 'task'   then (select hidden_by from public.tasks where id = p_item_id)
      end;
      if v_hidden_by is distinct from v_uid then
        raise exception 'only a moderator can restore this item' using errcode = '42501';
      end if;
    end if;
  end if;

  perform public._set_hidden(p_item_type, p_item_id, p_hide, v_reason, v_uid);

  insert into public.activity_log (project_id, actor_id, action, meta)
    values (v_project, v_uid, case when p_hide then 'item_hidden' else 'item_unhidden' end,
            jsonb_build_object('item_type', p_item_type, 'item_id', p_item_id, 'reason', v_reason));
  insert into public.moderation_log (actor_id, action, item_type, item_id, project_id, reason)
    values (v_uid, case when p_hide then 'hide' else 'unhide' end, p_item_type, p_item_id, v_project, v_reason);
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
  v_project uuid;
begin
  if auth.uid() is null or not public.is_moderator() then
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
  v_project := public.item_project_id(v_flag.item_type, v_flag.item_id);
  if v_project is not null then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (v_project, auth.uid(), 'flag_resolved',
              jsonb_build_object('flag_id', p_flag_id, 'resolution', p_resolution,
                                 'item_type', v_flag.item_type, 'item_id', v_flag.item_id));
  end if;
  insert into public.moderation_log (actor_id, action, item_type, item_id, project_id, meta)
    values (auth.uid(), 'flag_' || p_resolution, v_flag.item_type, v_flag.item_id, v_project,
            jsonb_build_object('flag_id', p_flag_id, 'category', v_flag.category));
end;
$$;
revoke execute on function public.resolve_flag(uuid, text) from public, anon;
grant execute on function public.resolve_flag(uuid, text) to authenticated;

-- Community auto-hold: 3 distinct established reporters (trust >= 1, account >= 3 days)
-- or one moderator report hold a thread/post/need/update pending review. Reversible
-- (moderate_item hide=false). Items authored by stewards (trust 3) are never auto-held.
create or replace function public.flags_after_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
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
      and u.trust_level >= 1 and u.created_at < now() - interval '3 days';
  if v_n >= 3 or coalesce(v_reporter_mod, false) then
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
                jsonb_build_object('reporters', v_n, 'category', new.category));
    end if;
  end if;
  return null;
end;
$$;
drop trigger if exists flags_after_insert on public.flags;
create trigger flags_after_insert
  after insert on public.flags
  for each row execute function public.flags_after_insert();
revoke execute on function public.flags_before_insert(), public.flags_after_insert()
  from public, anon, authenticated;

-- Moderator queue: one row per reported item.
create or replace view public.flag_queue
with (security_invoker = true) as
select f.item_type, f.item_id,
       count(*) as open_flags,
       count(distinct f.user_id) as reporters,
       array_agg(distinct f.category) as categories,
       min(f.created_at) as first_reported_at,
       max(f.created_at) as last_reported_at
from public.flags f
where f.status = 'open'
group by f.item_type, f.item_id;
grant select on public.flag_queue to authenticated;
grant select on public.flag_queue to service_role;

-- ---------------------------------------------------------------------------
-- 4. Sanctions and role management (moderators / admins)
-- ---------------------------------------------------------------------------

create or replace function public.sanction_user(
  p_user_id uuid, p_kind text, p_days int, p_reason text
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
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
revoke execute on function public.sanction_user(uuid, text, int, text) from public, anon;
grant execute on function public.sanction_user(uuid, text, int, text) to authenticated;

create or replace function public.revoke_sanction(p_sanction_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare v_uid uuid;
begin
  if auth.uid() is null or not public.is_moderator() then
    raise exception 'moderators only' using errcode = '42501';
  end if;
  update public.user_sanctions set revoked_at = now(), revoked_by = auth.uid()
    where id = p_sanction_id and revoked_at is null
    returning user_id into v_uid;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  insert into public.moderation_log (actor_id, action, item_type, item_id, meta)
    values (auth.uid(), 'sanction_revoked', 'user', v_uid, jsonb_build_object('sanction_id', p_sanction_id));
  perform public.recompute_trust_level(v_uid);
end;
$$;
revoke execute on function public.revoke_sanction(uuid) from public, anon;
grant execute on function public.revoke_sanction(uuid) to authenticated;

-- Admin: appoint moderators / stewards. trust_level 3 = steward; auto levels are 0..2.
create or replace function public.admin_set_user_standing(
  p_user_id uuid, p_is_moderator boolean default null, p_trust_level smallint default null
)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_trust_level is not null and p_trust_level not between 0 and 3 then
    raise exception 'invalid trust level' using errcode = '22023';
  end if;
  update public.users
    set is_moderator = coalesce(p_is_moderator, is_moderator),
        trust_level = coalesce(p_trust_level, trust_level)
    where id = p_user_id;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  insert into public.moderation_log (actor_id, action, item_type, item_id, meta)
    values (auth.uid(), 'standing_changed', 'user', p_user_id,
            jsonb_build_object('is_moderator', p_is_moderator, 'trust_level', p_trust_level));
end;
$$;
revoke execute on function public.admin_set_user_standing(uuid, boolean, smallint) from public, anon;
grant execute on function public.admin_set_user_standing(uuid, boolean, smallint) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Endorsements by discipline (peer, non-self, rate limited, context required)
-- ---------------------------------------------------------------------------

create table if not exists public.endorsements (
  id uuid primary key default gen_random_uuid(),
  endorser_id uuid not null references public.users(id) on delete cascade,
  endorsee_id uuid not null references public.users(id) on delete cascade,
  discipline_id smallint not null references public.disciplines(id) on delete cascade,
  skill_id int references public.skills(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,   -- where you worked together
  note varchar(280),
  created_at timestamptz not null default now(),
  unique (endorser_id, endorsee_id, discipline_id),
  check (endorser_id <> endorsee_id)
);
create index if not exists endorsements_endorsee_idx on public.endorsements (endorsee_id, discipline_id);
create index if not exists endorsements_endorser_idx on public.endorsements (endorser_id, created_at desc);
alter table public.endorsements enable row level security;

-- "Have these two actually interacted?" Collusion rings need real shared context:
-- same team, or visible replies in the same thread, or a reaction to the other's post.
create or replace function public.have_interacted(p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
           select 1 from public.team_members a
           join public.team_members b on b.project_id = a.project_id
           where a.user_id = p_a and b.user_id = p_b)
      or exists (
           select 1 from public.posts pa
           join public.posts pb on pb.thread_id = pa.thread_id
           where pa.author_id = p_a and pb.author_id = p_b
             and pa.hidden_at is null and pb.hidden_at is null
             and pa.created_at > now() - interval '180 days' and pb.created_at > now() - interval '180 days')
      or exists (
           select 1 from public.reactions r
           join public.posts p on p.id = r.post_id
           where r.user_id = p_a and p.author_id = p_b)
      or exists (
           select 1 from public.reactions r
           join public.posts p on p.id = r.post_id
           where r.user_id = p_b and p.author_id = p_a);
$$;
revoke execute on function public.have_interacted(uuid, uuid) from public, anon, authenticated;

create or replace function public.endorsements_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.can_participate() then
    raise exception 'participation_restricted' using errcode = '42501';
  end if;
  if public.trust_level_of(new.endorser_id) < 1 then
    raise exception 'endorser_not_established' using errcode = '42501';
  end if;
  if new.skill_id is not null and not exists
     (select 1 from public.skills s where s.id = new.skill_id and s.discipline_id = new.discipline_id) then
    raise exception 'skill_not_in_discipline' using errcode = '22023';
  end if;
  if not public.have_interacted(new.endorser_id, new.endorsee_id) then
    raise exception 'no_shared_context' using errcode = '22023';
  end if;
  perform public.check_rate_limit('endorse', 10, interval '1 day');
  return new;
end;
$$;
drop trigger if exists endorsements_before_insert on public.endorsements;
create trigger endorsements_before_insert
  before insert on public.endorsements
  for each row execute function public.endorsements_before_insert();
revoke execute on function public.endorsements_before_insert() from public, anon, authenticated;

drop policy if exists "endorsements are publicly readable" on public.endorsements;
create policy "endorsements are publicly readable" on public.endorsements for select using (true);
drop policy if exists "members endorse peers" on public.endorsements;
create policy "members endorse peers" on public.endorsements
  for insert to authenticated
  with check (endorser_id = (select auth.uid()) and endorser_id <> endorsee_id);
drop policy if exists "members withdraw their endorsements" on public.endorsements;
create policy "members withdraw their endorsements" on public.endorsements
  for delete to authenticated using (endorser_id = (select auth.uid()));
revoke all on public.endorsements from anon, authenticated;
grant select on public.endorsements to anon, authenticated;
grant insert (endorser_id, endorsee_id, discipline_id, skill_id, project_id, note), delete
  on public.endorsements to authenticated;
grant all on public.endorsements to service_role;

-- Per-discipline standing (profile "karma by lens"): derived, no extra write path.
create or replace view public.member_discipline_stats
with (security_invoker = true) as
select user_id, discipline_id,
       sum(endorsements)::int as endorsements,
       sum(contribution_weight)::int as contribution_weight,
       sum(accepted_answers)::int as accepted_answers
from (
  select e.endorsee_id as user_id, e.discipline_id, count(*) as endorsements,
         0::bigint as contribution_weight, 0::bigint as accepted_answers
  from public.endorsements e group by 1, 2
  union all
  select c.user_id, c.discipline_id, 0, sum(c.weight), count(*) filter (where c.kind = 'answer_accepted')
  from public.contributions c
  where c.revoked_at is null and c.discipline_id is not null group by 1, 2
) s
group by user_id, discipline_id;
grant select on public.member_discipline_stats to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Professional attestations (self-declared; optionally admin-verified)
-- ---------------------------------------------------------------------------
-- A badge never grants authority: it is shown with its status ("self-declared" vs
-- "verified by build4good") and the advice disclaimer still applies.

create table if not exists public.attestations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  discipline_id smallint not null references public.disciplines(id) on delete restrict,
  credential_type text not null
    check (credential_type in ('licence', 'degree', 'certification', 'employment', 'membership', 'other')),
  title varchar(120) not null check (char_length(btrim(title)) >= 2),
  issuer varchar(120),
  jurisdiction varchar(80),
  year_obtained smallint check (year_obtained is null or year_obtained between 1950 and 2100),
  expires_on date,
  status text not null default 'self_declared'
    check (status in ('self_declared', 'pending_verification', 'verified', 'rejected', 'revoked')),
  -- the exact disclaimer text version the member acknowledged
  disclaimer_version text not null references public.disclaimers(version),
  disclaimer_ack_at timestamptz not null default now(),
  verified_by uuid references public.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists attestations_user_idx on public.attestations (user_id);
create index if not exists attestations_pending_idx on public.attestations (created_at) where status = 'pending_verification';
alter table public.attestations enable row level security;

-- evidence the public must never see
create table if not exists public.attestation_private (
  attestation_id uuid primary key references public.attestations(id) on delete cascade,
  evidence_url text check (evidence_url is null or (evidence_url ~* '^https?://[^[:space:]]+$' and char_length(evidence_url) <= 500)),
  credential_ref varchar(120),
  verification_note text check (verification_note is null or char_length(verification_note) <= 1000)
);
alter table public.attestation_private enable row level security;

-- INSERT: definer (needs trust_level_of / rate limit).
create or replace function public.attestations_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if public.trust_level_of(new.user_id) < 1 then
    raise exception 'not_established_yet' using errcode = '42501';
  end if;
  if new.disclaimer_version is distinct from public.current_disclaimer_version('attestation') then
    raise exception 'disclaimer_not_acknowledged' using errcode = '22023';
  end if;
  if (select count(*) from public.attestations where user_id = new.user_id) >= 5 then
    raise exception 'too_many_attestations' using errcode = '22023';
  end if;
  perform public.check_rate_limit('attestation', 5, interval '1 day');
  new.status := 'self_declared';
  new.disclaimer_ack_at := now();
  new.verified_by := null;
  new.verified_at := null;
  return new;
end;
$$;
drop trigger if exists attestations_before_insert on public.attestations;
create trigger attestations_before_insert
  before insert on public.attestations
  for each row execute function public.attestations_before_insert();

-- UPDATE: INVOKER, so is_client_write() can tell an owner edit from an admin RPC.
-- Owner edits reset any verification: what was verified is no longer what is shown.
create or replace function public.attestations_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_client_write() then
    if (to_jsonb(new) - 'title' - 'issuer' - 'jurisdiction' - 'year_obtained' - 'expires_on' - 'updated_at')
       is distinct from
       (to_jsonb(old) - 'title' - 'issuer' - 'jurisdiction' - 'year_obtained' - 'expires_on' - 'updated_at') then
      raise exception 'immutable' using errcode = '42501';
    end if;
    new.status := 'self_declared';
    new.verified_by := null;
    new.verified_at := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists attestations_guard on public.attestations;
create trigger attestations_guard
  before update on public.attestations
  for each row execute function public.attestations_guard();
revoke execute on function public.attestations_guard(), public.attestations_before_insert()
  from public, anon, authenticated;

drop policy if exists "public attestations are readable" on public.attestations;
create policy "public attestations are readable" on public.attestations
  for select using (
    status in ('self_declared', 'pending_verification', 'verified')
    or user_id = (select auth.uid()) or (select public.is_moderator()));
drop policy if exists "members declare their own credentials" on public.attestations;
create policy "members declare their own credentials" on public.attestations
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_participate());
drop policy if exists "members edit their own credentials" on public.attestations;
create policy "members edit their own credentials" on public.attestations
  for update to authenticated
  using (user_id = (select auth.uid()) and status in ('self_declared', 'pending_verification', 'verified'))
  with check (user_id = (select auth.uid()));
drop policy if exists "members remove their own credentials" on public.attestations;
create policy "members remove their own credentials" on public.attestations
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.attestations from anon, authenticated;
grant select on public.attestations to anon, authenticated;
grant insert (user_id, discipline_id, credential_type, title, issuer, jurisdiction, year_obtained,
              expires_on, disclaimer_version) on public.attestations to authenticated;
grant update (title, issuer, jurisdiction, year_obtained, expires_on), delete on public.attestations to authenticated;
grant all on public.attestations to service_role;

drop policy if exists "owners and admins read attestation evidence" on public.attestation_private;
create policy "owners and admins read attestation evidence" on public.attestation_private
  for select to authenticated
  using ((select public.is_admin())
         or exists (select 1 from public.attestations a where a.id = attestation_id and a.user_id = (select auth.uid())));
revoke all on public.attestation_private from anon, authenticated;
grant select on public.attestation_private to authenticated;
grant all on public.attestation_private to service_role;

-- Owner submits evidence and asks for verification.
create or replace function public.request_attestation_verification(
  p_attestation_id uuid, p_evidence_url text, p_credential_ref text default null
)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.attestations
                 where id = p_attestation_id and user_id = auth.uid()
                   and status in ('self_declared', 'rejected')) then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  perform public.check_rate_limit('attestation_verify', 5, interval '1 day');
  insert into public.attestation_private (attestation_id, evidence_url, credential_ref)
    values (p_attestation_id, nullif(btrim(p_evidence_url), ''), left(nullif(btrim(p_credential_ref), ''), 120))
    on conflict (attestation_id) do update
      set evidence_url = excluded.evidence_url, credential_ref = excluded.credential_ref;
  update public.attestations set status = 'pending_verification', updated_at = now() where id = p_attestation_id;
end;
$$;
revoke execute on function public.request_attestation_verification(uuid, text, text) from public, anon;
grant execute on function public.request_attestation_verification(uuid, text, text) to authenticated;

-- Admin-only decision (the "admin-verified flag").
create or replace function public.verify_attestation(p_attestation_id uuid, p_verify boolean, p_note text default null)
returns void
language plpgsql
security definer set search_path = public
as $$
declare v_user uuid;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  update public.attestations
    set status = case when p_verify then 'verified' else 'rejected' end,
        verified_by = case when p_verify then auth.uid() else null end,
        verified_at = case when p_verify then now() else null end,
        updated_at = now()
    where id = p_attestation_id and status = 'pending_verification'
    returning user_id into v_user;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  update public.attestation_private set verification_note = left(nullif(btrim(p_note), ''), 1000)
    where attestation_id = p_attestation_id;
  insert into public.moderation_log (actor_id, action, item_type, item_id, meta)
    values (auth.uid(), case when p_verify then 'attestation_verified' else 'attestation_rejected' end,
            'user', v_user, jsonb_build_object('attestation_id', p_attestation_id));
end;
$$;
revoke execute on function public.verify_attestation(uuid, boolean, text) from public, anon;
grant execute on function public.verify_attestation(uuid, boolean, text) to authenticated;

-- Revoke a credential that turned out to be false (admin).
create or replace function public.revoke_attestation(p_attestation_id uuid, p_reason text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare v_user uuid;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  update public.attestations set status = 'revoked', verified_by = null, verified_at = null, updated_at = now()
    where id = p_attestation_id and status <> 'revoked' returning user_id into v_user;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  insert into public.moderation_log (actor_id, action, item_type, item_id, reason, meta)
    values (auth.uid(), 'attestation_revoked', 'user', v_user, left(btrim(p_reason), 1000),
            jsonb_build_object('attestation_id', p_attestation_id));
end;
$$;
revoke execute on function public.revoke_attestation(uuid, text) from public, anon;
grant execute on function public.revoke_attestation(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Admin-only access to private contact data
-- ---------------------------------------------------------------------------

create or replace function public.admin_user_contacts(p_user_ids uuid[])
returns table(id uuid, email text)
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if cardinality(p_user_ids) > 100 then
    raise exception 'too_many_ids' using errcode = '22023';
  end if;
  perform public.check_rate_limit('admin_contacts', 120, interval '1 hour');
  return query select u.id, u.email from public.users u where u.id = any (p_user_ids);
end;
$$;
revoke execute on function public.admin_user_contacts(uuid[]) from public, anon;
grant execute on function public.admin_user_contacts(uuid[]) to authenticated;

-- Search the member list including email (admins only; exact/prefix, paged).
create or replace function public.admin_find_users(p_query text, p_limit int default 25)
returns table(id uuid, handle text, name text, email text, trust_level smallint, created_at timestamptz)
language plpgsql
security definer set search_path = public
as $$
declare v_q text := lower(btrim(coalesce(p_query, '')));
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if char_length(v_q) < 2 then
    return;
  end if;
  perform public.check_rate_limit('admin_contacts', 120, interval '1 hour');
  return query
    select u.id, u.handle, u.name, u.email, u.trust_level, u.created_at
    from public.users u
    where lower(u.email) like v_q || '%' or u.handle like v_q || '%' or lower(u.name) like '%' || v_q || '%'
    order by u.created_at desc
    limit least(greatest(p_limit, 1), 100);
end;
$$;
revoke execute on function public.admin_find_users(text, int) from public, anon;
grant execute on function public.admin_find_users(text, int) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. BREAKING privacy hardening (ship together with the app change)
-- ---------------------------------------------------------------------------

-- 8a. Emails are no longer selectable by any client role. 0004 left a TODO for this.
revoke select (email) on public.users from authenticated;
revoke select (email) on public.users from anon;

-- 8b. github_username was client-updatable (0004 grants it): anyone could claim
-- another person's handle, and find_user_for_grant() matches on it. It is set
-- from OAuth metadata by handle_new_user() only.
revoke update (github_username) on public.users from authenticated;
