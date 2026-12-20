-- 0007 (proposed): needs board, offers ("I can help"), and team membership.
--
-- Depends on 0005 (disciplines/skills, rate-limit helpers) and 0006 (is_team_member stub).
--
-- How the pieces relate
--   project_needs   what a project is looking for ("a tenancy lawyer, ~3h/week")
--   offers          a member's "I can help" against ONE need (private to offerer + managers)
--   team_members    who is on the team and in what capacity (public identity/credit)
--   project_roles   PERMISSIONS only (maintainer / fact_editor) - unchanged from 0003.
--                   A role grant implies a team_members row; a team member has no powers
--                   unless they also hold a role. Leaving the team revokes the roles.

-- ---------------------------------------------------------------------------
-- 1. Helpers + counters
-- ---------------------------------------------------------------------------

create or replace function public.can_see_project(p_project_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.projects p
    where p.id = p_project_id
      and (p.hidden_at is null or public.is_admin() or p.proposer_id = auth.uid()));
$$;
revoke execute on function public.can_see_project(uuid) from public;
grant execute on function public.can_see_project(uuid) to anon, authenticated;

alter table public.projects
  add column if not exists open_needs_count int not null default 0,
  add column if not exists member_count int not null default 0;
grant select (open_needs_count, member_count) on public.projects to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.project_needs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid references public.users(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text not null default '' check (char_length(description) <= 4000),
  discipline_id smallint not null references public.disciplines(id) on delete restrict,
  est_hours_week smallint check (est_hours_week is null or est_hours_week between 1 and 80),
  est_hours_total smallint check (est_hours_total is null or est_hours_total between 1 and 5000),
  duration_weeks smallint check (duration_weeks is null or duration_weeks between 1 and 104),
  urgency text not null default 'normal' check (urgency in ('low', 'normal', 'high')),
  remote_ok boolean not null default true,
  slots smallint not null default 1 check (slots between 1 and 20),
  filled_count smallint not null default 0,
  offer_count int not null default 0,
  status text not null default 'open' check (status in ('open', 'filled', 'closed')),
  thread_id uuid references public.threads(id) on delete set null,   -- optional discussion
  expires_at timestamptz default (now() + interval '120 days'),
  closed_at timestamptz,
  hidden_at timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 500),
  hidden_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (filled_count <= slots)
);
create index if not exists project_needs_project_idx on public.project_needs (project_id, status);
create index if not exists project_needs_open_idx
  on public.project_needs (discipline_id, created_at desc, id desc)
  where status = 'open' and hidden_at is null;
create index if not exists project_needs_expiry_idx on public.project_needs (expires_at) where status = 'open';
alter table public.project_needs enable row level security;

create table if not exists public.need_skills (
  need_id uuid not null references public.project_needs(id) on delete cascade,
  skill_id int not null references public.skills(id) on delete cascade,
  is_required boolean not null default false,
  primary key (need_id, skill_id)
);
create index if not exists need_skills_skill_idx on public.need_skills (skill_id);
alter table public.need_skills enable row level security;

create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  need_id uuid not null references public.project_needs(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,   -- trigger-forced
  user_id uuid not null references public.users(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 10 and 2000),
  hours_per_week smallint check (hours_per_week is null or hours_per_week between 1 and 80),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  decided_by uuid references public.users(id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 1000),
  created_at timestamptz not null default now()
);
create unique index if not exists offers_one_live_per_need_user
  on public.offers (need_id, user_id) where status in ('pending', 'accepted');
create index if not exists offers_need_idx on public.offers (need_id, status, created_at);
create index if not exists offers_user_idx on public.offers (user_id, created_at desc);
create index if not exists offers_project_pending_idx on public.offers (project_id) where status = 'pending';
alter table public.offers enable row level security;

create table if not exists public.team_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role_label varchar(60) not null default 'Contributor',
  discipline_id smallint references public.disciplines(id) on delete set null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  added_by uuid references public.users(id) on delete set null,
  source_offer_id uuid references public.offers(id) on delete set null,
  primary key (project_id, user_id)
);
create index if not exists team_members_user_idx on public.team_members (user_id) where left_at is null;
create index if not exists team_members_project_idx on public.team_members (project_id) where left_at is null;
alter table public.team_members enable row level security;

-- ---------------------------------------------------------------------------
-- 3. Team helpers (replace the 0006 stub) and backfill
-- ---------------------------------------------------------------------------

create or replace function public.is_team_member(p_project_id uuid, p_uid uuid default auth.uid())
returns boolean
language plpgsql stable security definer set search_path = public
as $$
begin
  return exists (select 1 from public.team_members m
                 where m.project_id = p_project_id and m.user_id = p_uid and m.left_at is null)
      or exists (select 1 from public.projects p where p.id = p_project_id and p.proposer_id = p_uid)
      or exists (select 1 from public.project_roles r where r.project_id = p_project_id and r.user_id = p_uid);
end;
$$;

-- Ensure a team row exists for the proposer and every role holder.
insert into public.team_members (project_id, user_id, role_label, joined_at)
select p.id, p.proposer_id, 'Proposer', p.created_at
from public.projects p where p.proposer_id is not null
on conflict (project_id, user_id) do nothing;

insert into public.team_members (project_id, user_id, role_label, joined_at, added_by)
select r.project_id, r.user_id,
       case when bool_or(r.role = 'maintainer') then 'Maintainer' else 'Fact editor' end,
       min(r.granted_at), min(r.granted_by::text)::uuid
from public.project_roles r
group by r.project_id, r.user_id
on conflict (project_id, user_id) do nothing;

update public.projects p set member_count = c.n
from (select project_id, count(*) n from public.team_members where left_at is null group by project_id) c
where c.project_id = p.id;

-- ---------------------------------------------------------------------------
-- 4. RLS + grants
-- ---------------------------------------------------------------------------

drop policy if exists "visible needs are readable" on public.project_needs;
create policy "visible needs are readable" on public.project_needs
  for select using (
    public.can_see_project(project_id)
    and (hidden_at is null or (select public.is_moderator()) or public.can_manage_project(project_id)));
drop policy if exists "managers post needs" on public.project_needs;
create policy "managers post needs" on public.project_needs
  for insert to authenticated
  with check (created_by = (select auth.uid()) and public.can_manage_project(project_id)
              and public.can_participate());
drop policy if exists "managers edit needs" on public.project_needs;
create policy "managers edit needs" on public.project_needs
  for update to authenticated
  using (public.can_manage_project(project_id) and hidden_at is null)
  with check (public.can_manage_project(project_id));
revoke all on public.project_needs from anon, authenticated;
grant select on public.project_needs to anon, authenticated;
grant insert (project_id, created_by, title, description, discipline_id, est_hours_week,
              est_hours_total, duration_weeks, urgency, remote_ok, slots, thread_id, expires_at)
  on public.project_needs to authenticated;
grant update (title, description, discipline_id, est_hours_week, est_hours_total, duration_weeks,
              urgency, remote_ok, slots, status, thread_id, expires_at)
  on public.project_needs to authenticated;
grant all on public.project_needs to service_role;

drop policy if exists "need skills are readable" on public.need_skills;
create policy "need skills are readable" on public.need_skills
  for select using (exists (select 1 from public.project_needs n where n.id = need_id));
drop policy if exists "managers add need skills" on public.need_skills;
create policy "managers add need skills" on public.need_skills
  for insert to authenticated
  with check (exists (select 1 from public.project_needs n where n.id = need_id and public.can_manage_project(n.project_id)));
drop policy if exists "managers remove need skills" on public.need_skills;
create policy "managers remove need skills" on public.need_skills
  for delete to authenticated
  using (exists (select 1 from public.project_needs n where n.id = need_id and public.can_manage_project(n.project_id)));
revoke all on public.need_skills from anon, authenticated;
grant select on public.need_skills to anon, authenticated;
grant insert (need_id, skill_id, is_required), delete on public.need_skills to authenticated;
grant all on public.need_skills to service_role;

-- offers: private to the offerer and the project's managers (+ moderators)
drop policy if exists "offerers and managers read offers" on public.offers;
create policy "offerers and managers read offers" on public.offers
  for select to authenticated
  using (user_id = (select auth.uid()) or public.can_manage_project(project_id) or (select public.is_moderator()));
drop policy if exists "members make their own offers" on public.offers;
create policy "members make their own offers" on public.offers
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_participate()
              and exists (select 1 from public.project_needs n where n.id = need_id));
revoke all on public.offers from anon, authenticated;
grant select on public.offers to authenticated;
grant insert (need_id, user_id, message, hours_per_week) on public.offers to authenticated;
grant all on public.offers to service_role;
-- decisions / withdrawals only through respond_to_offer() / withdraw_offer()

drop policy if exists "team is publicly readable" on public.team_members;
create policy "team is publicly readable" on public.team_members
  for select using (
    public.can_see_project(project_id)
    and (left_at is null or user_id = (select auth.uid()) or public.can_manage_project(project_id)));
revoke all on public.team_members from anon, authenticated;
grant select on public.team_members to anon, authenticated;
grant all on public.team_members to service_role;
-- membership changes only through offers / add_team_member() / leave_team() / remove_team_member()

-- ---------------------------------------------------------------------------
-- 5. Triggers
-- ---------------------------------------------------------------------------

create or replace function public.needs_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if (select count(*) from public.project_needs
      where project_id = new.project_id and status = 'open') >= 12 then
    raise exception 'too_many_open_needs' using errcode = '22023';
  end if;
  if (select status from public.projects where id = new.project_id) = 'archived' then
    raise exception 'project_archived' using errcode = '22023';
  end if;
  perform public.check_rate_limit_scaled('need', 6, interval '1 day');
  new.filled_count := 0;
  new.offer_count := 0;
  new.status := 'open';
  return new;
end;
$$;
drop trigger if exists needs_before_insert on public.project_needs;
create trigger needs_before_insert
  before insert on public.project_needs
  for each row execute function public.needs_before_insert();

-- Clients may only toggle open <-> closed; 'filled' is derived.
create or replace function public.needs_guard_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_client_write() then
    if new.project_id is distinct from old.project_id or new.created_by is distinct from old.created_by then
      raise exception 'immutable' using errcode = '42501';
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
drop trigger if exists needs_guard_update on public.project_needs;
create trigger needs_guard_update
  before update on public.project_needs
  for each row execute function public.needs_guard_update();

create or replace function public.needs_after_change()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_was boolean := tg_op = 'UPDATE' and old.status = 'open' and old.hidden_at is null;
  v_is boolean := new.status = 'open' and new.hidden_at is null;
begin
  if v_was is distinct from v_is then
    update public.projects
      set open_needs_count = greatest(open_needs_count + (case when v_is then 1 else -1 end), 0)
      where id = new.project_id;
  end if;
  if tg_op = 'INSERT' and new.hidden_at is null and not public.activity_log_suppressed() then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (new.project_id, new.created_by, 'need_posted',
              jsonb_build_object('need_id', new.id, 'discipline_id', new.discipline_id));
  end if;
  return null;
end;
$$;
drop trigger if exists needs_after_change on public.project_needs;
create trigger needs_after_change
  after insert or update of status, hidden_at on public.project_needs
  for each row execute function public.needs_after_change();

-- need_skills cap (8 per need)
create or replace function public.need_skills_cap()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if (select count(*) from public.need_skills where need_id = new.need_id) >= 8 then
    raise exception 'too_many_need_skills' using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists need_skills_cap on public.need_skills;
create trigger need_skills_cap
  before insert on public.need_skills
  for each row execute function public.need_skills_cap();

-- archiving a project closes its open needs
create or replace function public.projects_close_needs_on_archive()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.status = 'archived' and old.status is distinct from 'archived' then
    update public.project_needs set status = 'closed', closed_at = now()
      where project_id = new.id and status = 'open';
  end if;
  return null;
end;
$$;
drop trigger if exists projects_close_needs_on_archive on public.projects;
create trigger projects_close_needs_on_archive
  after update of status on public.projects
  for each row execute function public.projects_close_needs_on_archive();

create or replace function public.offers_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare n public.project_needs%rowtype;
begin
  if auth.uid() is not null and not public.can_participate() then
    raise exception 'participation_restricted' using errcode = '42501';
  end if;
  select * into n from public.project_needs where id = new.need_id;
  if not found or n.hidden_at is not null or n.status <> 'open'
     or (n.expires_at is not null and n.expires_at < now()) then
    raise exception 'need_not_open' using errcode = 'NF001';
  end if;
  new.project_id := n.project_id;
  new.status := 'pending';
  new.decided_by := null;
  new.decided_at := null;
  if public.is_team_member(n.project_id, new.user_id) then
    raise exception 'already_on_team' using errcode = '22023';
  end if;
  if (select count(*) from public.offers where user_id = new.user_id and status = 'pending') >= 20 then
    raise exception 'too_many_pending_offers' using errcode = '22023';
  end if;
  perform public.check_rate_limit_scaled('offer', 5, interval '1 day');
  return new;
end;
$$;
drop trigger if exists offers_before_insert on public.offers;
create trigger offers_before_insert
  before insert on public.offers
  for each row execute function public.offers_before_insert();

create or replace function public.offers_after_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  update public.project_needs set offer_count = offer_count + 1 where id = new.need_id;
  return null;
end;
$$;
drop trigger if exists offers_after_insert on public.offers;
create trigger offers_after_insert
  after insert on public.offers
  for each row execute function public.offers_after_insert();

-- team_members counters
create or replace function public.team_members_after_change()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_pid uuid := coalesce(new.project_id, old.project_id);
begin
  update public.projects
    set member_count = (select count(*) from public.team_members m where m.project_id = v_pid and m.left_at is null)
    where id = v_pid;
  return null;
end;
$$;
drop trigger if exists team_members_after_change on public.team_members;
create trigger team_members_after_change
  after insert or update of left_at or delete on public.team_members
  for each row execute function public.team_members_after_change();

-- proposer and role holders are always on the team
create or replace function public.projects_add_proposer_to_team()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.proposer_id is not null then
    insert into public.team_members (project_id, user_id, role_label, joined_at)
      values (new.id, new.proposer_id, 'Proposer', now())
      on conflict (project_id, user_id) do nothing;
  end if;
  return null;
end;
$$;
drop trigger if exists projects_add_proposer_to_team on public.projects;
create trigger projects_add_proposer_to_team
  after insert on public.projects
  for each row execute function public.projects_add_proposer_to_team();

create or replace function public.project_roles_sync_team()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.team_members (project_id, user_id, role_label, joined_at, added_by)
    values (new.project_id, new.user_id,
            case new.role when 'maintainer' then 'Maintainer' else 'Fact editor' end,
            now(), new.granted_by)
    on conflict (project_id, user_id) do update
      set left_at = null
      where public.team_members.left_at is not null;
  return null;
end;
$$;
drop trigger if exists project_roles_sync_team on public.project_roles;
create trigger project_roles_sync_team
  after insert on public.project_roles
  for each row execute function public.project_roles_sync_team();

revoke execute on function
  public.needs_before_insert(), public.needs_guard_update(), public.needs_after_change(),
  public.need_skills_cap(), public.projects_close_needs_on_archive(), public.offers_before_insert(),
  public.offers_after_insert(), public.team_members_after_change(),
  public.projects_add_proposer_to_team(), public.project_roles_sync_team()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. RPCs
-- ---------------------------------------------------------------------------

-- Atomically creates a need with its skills.
create or replace function public.create_need(
  p_project_id uuid,
  p_title text,
  p_description text,
  p_discipline_slug text,
  p_skill_slugs text[] default '{}',
  p_est_hours_week smallint default null,
  p_est_hours_total smallint default null,
  p_duration_weeks smallint default null,
  p_urgency text default 'normal',
  p_slots smallint default 1,
  p_required_skill_slugs text[] default '{}'
)
returns uuid
language plpgsql
security invoker set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_disc smallint;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  select id into v_disc from public.disciplines where slug = p_discipline_slug;
  if v_disc is null then
    raise exception 'unknown_discipline' using errcode = '22023';
  end if;
  insert into public.project_needs (project_id, created_by, title, description, discipline_id,
         est_hours_week, est_hours_total, duration_weeks, urgency, slots)
    values (p_project_id, v_uid, btrim(p_title), coalesce(p_description, ''), v_disc,
            p_est_hours_week, p_est_hours_total, p_duration_weeks, coalesce(p_urgency, 'normal'),
            coalesce(p_slots, 1))
    returning id into v_id;
  -- skills may come from any discipline (a UX need can list user-research and frontend)
  insert into public.need_skills (need_id, skill_id, is_required)
    select v_id, s.id, s.slug = any (coalesce(p_required_skill_slugs, '{}'))
    from public.skills s
    where s.slug = any (coalesce(p_skill_slugs, '{}')) or s.slug = any (coalesce(p_required_skill_slugs, '{}'))
    limit 8;
  return v_id;
end;
$$;
revoke execute on function public.create_need(uuid, text, text, text, text[], smallint, smallint, smallint, text, smallint, text[]) from public, anon;
grant execute on function public.create_need(uuid, text, text, text, text[], smallint, smallint, smallint, text, smallint, text[]) to authenticated;

create or replace function public.respond_to_offer(
  p_offer_id uuid, p_accept boolean, p_note text default null, p_role_label text default null
)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  o public.offers%rowtype;
  n public.project_needs%rowtype;
  v_label text;
  v_prev text;
begin
  select * into o from public.offers where id = p_offer_id for update;
  if not found or not public.can_manage_project(o.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if o.status <> 'pending' then
    raise exception 'offer_not_pending' using errcode = '22023';
  end if;
  select * into n from public.project_needs where id = o.need_id for update;

  if not p_accept then
    update public.offers set status = 'declined', decided_by = auth.uid(), decided_at = now(),
           decision_note = left(nullif(btrim(p_note), ''), 1000)
      where id = o.id;
    return;
  end if;

  if n.status <> 'open' or n.filled_count >= n.slots then
    raise exception 'need_full' using errcode = '22023';
  end if;
  select coalesce(nullif(btrim(p_role_label), ''), d.label) into v_label
    from public.disciplines d where d.id = n.discipline_id;

  update public.offers set status = 'accepted', decided_by = auth.uid(), decided_at = now(),
         decision_note = left(nullif(btrim(p_note), ''), 1000)
    where id = o.id;

  insert into public.team_members (project_id, user_id, role_label, discipline_id, added_by, source_offer_id, joined_at)
    values (o.project_id, o.user_id, left(v_label, 60), n.discipline_id, auth.uid(), o.id, now())
    on conflict (project_id, user_id) do update
      set left_at = null, role_label = excluded.role_label, discipline_id = excluded.discipline_id,
          added_by = excluded.added_by, source_offer_id = excluded.source_offer_id, joined_at = now();

  update public.project_needs
    set filled_count = filled_count + 1,
        status = case when filled_count + 1 >= slots then 'filled' else status end,
        updated_at = now()
    where id = n.id;

  if not public.activity_log_suppressed() then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (o.project_id, auth.uid(), 'offer_accepted',
              jsonb_build_object('need_id', n.id, 'user_id', o.user_id, 'discipline_id', n.discipline_id));
  end if;
end;
$$;
revoke execute on function public.respond_to_offer(uuid, boolean, text, text) from public, anon;
grant execute on function public.respond_to_offer(uuid, boolean, text, text) to authenticated;

create or replace function public.withdraw_offer(p_offer_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  update public.offers set status = 'withdrawn', decided_at = now()
    where id = p_offer_id and user_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
end;
$$;
revoke execute on function public.withdraw_offer(uuid) from public, anon;
grant execute on function public.withdraw_offer(uuid) to authenticated;

-- Managers add someone directly (e.g. a friend who agreed off-platform).
create or replace function public.add_team_member(
  p_project_id uuid, p_user_id uuid, p_role_label text default 'Contributor', p_discipline_slug text default null
)
returns void
language plpgsql
security definer set search_path = public
as $$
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
  insert into public.team_members (project_id, user_id, role_label, discipline_id, added_by)
    values (p_project_id, p_user_id, left(coalesce(nullif(btrim(p_role_label), ''), 'Contributor'), 60),
            v_disc, auth.uid())
    on conflict (project_id, user_id) do update
      set left_at = null, role_label = excluded.role_label,
          discipline_id = coalesce(excluded.discipline_id, public.team_members.discipline_id);
end;
$$;
revoke execute on function public.add_team_member(uuid, uuid, text, text) from public, anon;
grant execute on function public.add_team_member(uuid, uuid, text, text) to authenticated;

create or replace function public.remove_team_member(p_project_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  -- members may remove themselves; managers may remove others
  if p_user_id is distinct from auth.uid() and not public.can_manage_project(p_project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.projects p where p.id = p_project_id and p.proposer_id = p_user_id) then
    raise exception 'proposer_cannot_leave' using errcode = '22023';
  end if;
  update public.team_members set left_at = now() where project_id = p_project_id and user_id = p_user_id and left_at is null;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  -- losing team membership revokes permissions (project_roles has no client DELETE)
  delete from public.project_roles where project_id = p_project_id and user_id = p_user_id;
end;
$$;
revoke execute on function public.remove_team_member(uuid, uuid) from public, anon;
grant execute on function public.remove_team_member(uuid, uuid) to authenticated;

-- cron: close needs past their expiry (Cloudflare Cron -> service role)
create or replace function public.expire_needs()
returns int
language plpgsql
security definer set search_path = public
as $$
declare n int;
begin
  update public.project_needs set status = 'closed', closed_at = now()
    where status = 'open' and expires_at is not null and expires_at < now();
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.expire_needs() from public, anon, authenticated;
grant execute on function public.expire_needs() to service_role;
