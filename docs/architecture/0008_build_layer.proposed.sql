-- 0008 (proposed): build layer. Links, milestones, lightweight tasks, project
-- updates (the feed's "what shipped"), and the contributions ledger.
--
-- Depends on 0005..0007. Re-runnable.
--
-- Design notes
--   * Tasks are deliberately lite (title, status, assignee, due). This is a
--     coordination aid, not Jira: real work lives in the project's repo/docs.
--   * The contributions ledger is append-mostly and AUTO-LOGGED by triggers:
--       accepted answer  -> credit to the answer's author (lens = post lens)
--       task done        -> credit to the assignee
--       update posted    -> credit to the author
--     plus `manual` credit that only a project manager can give to someone else.
--     Reversals set revoked_at (never delete), so history stays auditable.

-- ---------------------------------------------------------------------------
-- 1. Counters on projects
-- ---------------------------------------------------------------------------

alter table public.projects
  add column if not exists update_count int not null default 0,
  add column if not exists last_update_at timestamptz;
grant select (update_count, last_update_at) on public.projects to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.project_links (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null default 'other'
    check (kind in ('repo', 'demo', 'docs', 'design', 'chat', 'funding', 'other')),
  label varchar(80) not null check (char_length(btrim(label)) >= 1),
  url text not null check (url ~* '^https?://[^[:space:]]+$' and char_length(url) <= 500),
  position smallint not null default 0,
  added_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (project_id, url)
);
create index if not exists project_links_project_idx on public.project_links (project_id, position);
alter table public.project_links enable row level security;

create table if not exists public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 140),
  description text not null default '' check (char_length(description) <= 2000),
  due_on date,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'done', 'dropped')),
  position smallint not null default 0,
  completed_at timestamptz,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists milestones_project_idx on public.milestones (project_id, position, due_on);
alter table public.milestones enable row level security;

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  milestone_id uuid references public.milestones(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 3 and 140),
  description text not null default '' check (char_length(description) <= 2000),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'review', 'done', 'cancelled')),
  assignee_id uuid references public.users(id) on delete set null,
  due_on date,
  discipline_id smallint references public.disciplines(id) on delete set null,
  position smallint not null default 0,
  created_by uuid references public.users(id) on delete set null,
  done_at timestamptz,
  done_by uuid references public.users(id) on delete set null,
  hidden_at timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 500),
  hidden_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tasks_project_status_idx on public.tasks (project_id, status, position);
create index if not exists tasks_assignee_idx on public.tasks (assignee_id, status) where assignee_id is not null;
create index if not exists tasks_milestone_idx on public.tasks (milestone_id) where milestone_id is not null;
alter table public.tasks enable row level security;

create table if not exists public.project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  author_id uuid references public.users(id) on delete set null,
  kind text not null default 'progress'
    check (kind in ('progress', 'milestone', 'release', 'call_for_help', 'note')),
  title text not null check (char_length(btrim(title)) between 3 and 140),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  milestone_id uuid references public.milestones(id) on delete set null,
  edited_at timestamptz,
  hidden_at timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 500),
  hidden_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists project_updates_project_idx on public.project_updates (project_id, created_at desc, id desc)
  where hidden_at is null;
alter table public.project_updates enable row level security;

create table if not exists public.contributions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('answer_accepted', 'task_done', 'update_posted', 'manual')),
  source_id uuid not null default gen_random_uuid(),       -- post / task / update id (random for manual)
  discipline_id smallint references public.disciplines(id) on delete set null,
  weight smallint not null default 1 check (weight between 1 and 10),
  note varchar(280),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (kind, source_id, user_id)
);
create index if not exists contributions_user_idx on public.contributions (user_id, created_at desc) where revoked_at is null;
create index if not exists contributions_project_idx on public.contributions (project_id, created_at desc) where revoked_at is null;
alter table public.contributions enable row level security;

-- Backfill: the repo link on the fact sheet becomes a first-class link.
insert into public.project_links (project_id, kind, label, url, added_by)
select p.id, 'repo', 'Repository', p.existing_repo_url, p.proposer_id
from public.projects p
where p.existing_repo_url is not null and p.existing_repo_url ~* '^https?://[^[:space:]]+$'
on conflict (project_id, url) do nothing;

-- ---------------------------------------------------------------------------
-- 3. RLS + grants
-- ---------------------------------------------------------------------------

drop policy if exists "links are publicly readable" on public.project_links;
create policy "links are publicly readable" on public.project_links
  for select using (public.can_see_project(project_id));
drop policy if exists "fact editors add links" on public.project_links;
create policy "fact editors add links" on public.project_links
  for insert to authenticated
  with check (added_by = (select auth.uid()) and public.can_edit_factsheet(project_id) and public.can_participate());
drop policy if exists "fact editors edit links" on public.project_links;
create policy "fact editors edit links" on public.project_links
  for update to authenticated
  using (public.can_edit_factsheet(project_id)) with check (public.can_edit_factsheet(project_id));
drop policy if exists "fact editors remove links" on public.project_links;
create policy "fact editors remove links" on public.project_links
  for delete to authenticated using (public.can_edit_factsheet(project_id));
revoke all on public.project_links from anon, authenticated;
grant select on public.project_links to anon, authenticated;
grant insert (project_id, kind, label, url, position, added_by) on public.project_links to authenticated;
grant update (kind, label, url, position), delete on public.project_links to authenticated;
grant all on public.project_links to service_role;

drop policy if exists "milestones are publicly readable" on public.milestones;
create policy "milestones are publicly readable" on public.milestones
  for select using (public.can_see_project(project_id));
drop policy if exists "managers write milestones" on public.milestones;
create policy "managers write milestones" on public.milestones
  for insert to authenticated
  with check (created_by = (select auth.uid()) and public.can_manage_project(project_id));
drop policy if exists "managers edit milestones" on public.milestones;
create policy "managers edit milestones" on public.milestones
  for update to authenticated
  using (public.can_manage_project(project_id)) with check (public.can_manage_project(project_id));
drop policy if exists "managers delete milestones" on public.milestones;
create policy "managers delete milestones" on public.milestones
  for delete to authenticated using (public.can_manage_project(project_id));
revoke all on public.milestones from anon, authenticated;
grant select on public.milestones to anon, authenticated;
grant insert (project_id, title, description, due_on, position, created_by) on public.milestones to authenticated;
grant update (title, description, due_on, status, position), delete on public.milestones to authenticated;
grant all on public.milestones to service_role;

drop policy if exists "visible tasks are readable" on public.tasks;
create policy "visible tasks are readable" on public.tasks
  for select using (public.can_see_project(project_id)
                    and (hidden_at is null or (select public.is_moderator()) or public.can_manage_project(project_id)));
drop policy if exists "team members create tasks" on public.tasks;
create policy "team members create tasks" on public.tasks
  for insert to authenticated
  with check (created_by = (select auth.uid()) and public.is_team_member(project_id) and public.can_participate());
drop policy if exists "managers assignees and creators edit tasks" on public.tasks;
create policy "managers assignees and creators edit tasks" on public.tasks
  for update to authenticated
  using (hidden_at is null and (public.can_manage_project(project_id)
         or assignee_id = (select auth.uid()) or created_by = (select auth.uid())
         or (assignee_id is null and public.is_team_member(project_id))))
  with check (public.is_team_member(project_id));
drop policy if exists "managers delete tasks" on public.tasks;
create policy "managers delete tasks" on public.tasks
  for delete to authenticated using (public.can_manage_project(project_id));
revoke all on public.tasks from anon, authenticated;
grant select on public.tasks to anon, authenticated;
grant insert (project_id, milestone_id, title, description, assignee_id, due_on, discipline_id, created_by)
  on public.tasks to authenticated;
grant update (milestone_id, title, description, status, assignee_id, due_on, discipline_id, position), delete
  on public.tasks to authenticated;
grant all on public.tasks to service_role;

drop policy if exists "visible updates are readable" on public.project_updates;
create policy "visible updates are readable" on public.project_updates
  for select using (public.can_see_project(project_id)
                    and (hidden_at is null or (select public.is_moderator()) or author_id = (select auth.uid())));
drop policy if exists "team members post updates" on public.project_updates;
create policy "team members post updates" on public.project_updates
  for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_team_member(project_id) and public.can_participate());
drop policy if exists "authors and managers edit updates" on public.project_updates;
create policy "authors and managers edit updates" on public.project_updates
  for update to authenticated
  using (hidden_at is null and (author_id = (select auth.uid()) or public.can_manage_project(project_id)))
  with check (author_id = (select auth.uid()) or public.can_manage_project(project_id));
drop policy if exists "authors and managers delete updates" on public.project_updates;
create policy "authors and managers delete updates" on public.project_updates
  for delete to authenticated
  using (author_id = (select auth.uid()) or public.can_manage_project(project_id));
revoke all on public.project_updates from anon, authenticated;
grant select on public.project_updates to anon, authenticated;
grant insert (project_id, author_id, kind, title, body, milestone_id) on public.project_updates to authenticated;
grant update (kind, title, body), delete on public.project_updates to authenticated;
grant all on public.project_updates to service_role;

drop policy if exists "contributions are publicly readable" on public.contributions;
create policy "contributions are publicly readable" on public.contributions
  for select using (public.can_see_project(project_id)
                    and (revoked_at is null or public.can_manage_project(project_id) or (select public.is_moderator())));
revoke all on public.contributions from anon, authenticated;
grant select on public.contributions to anon, authenticated;
grant all on public.contributions to service_role;
-- inserts only via triggers / add_contribution()

-- ---------------------------------------------------------------------------
-- 4. Triggers
-- ---------------------------------------------------------------------------

create or replace function public.project_links_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if (select count(*) from public.project_links where project_id = new.project_id) >= 20 then
    raise exception 'too_many_links' using errcode = '22023';
  end if;
  perform public.check_rate_limit_scaled('project_link', 20, interval '1 hour');
  return new;
end;
$$;
drop trigger if exists project_links_before_insert on public.project_links;
create trigger project_links_before_insert
  before insert on public.project_links
  for each row execute function public.project_links_before_insert();

create or replace function public.milestones_before_write()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.milestones where project_id = new.project_id) >= 30 then
      raise exception 'too_many_milestones' using errcode = '22023';
    end if;
  elsif new.status is distinct from old.status then
    new.completed_at := case when new.status = 'done' then now() else null end;
  end if;
  return new;
end;
$$;
drop trigger if exists milestones_before_write on public.milestones;
create trigger milestones_before_write
  before insert or update on public.milestones
  for each row execute function public.milestones_before_write();

create or replace function public.milestones_after_done()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' and not public.activity_log_suppressed() then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (new.project_id, auth.uid(), 'milestone_done', jsonb_build_object('milestone_id', new.id));
  end if;
  return null;
end;
$$;
drop trigger if exists milestones_after_done on public.milestones;
create trigger milestones_after_done
  after update of status on public.milestones
  for each row execute function public.milestones_after_done();

-- Tasks: field-level authority for non-managers + done bookkeeping.
create or replace function public.tasks_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_mgr boolean;
  v_diff text[];
begin
  if tg_op = 'INSERT' then
    if public.is_client_write() then
      if not public.can_manage_project(new.project_id)
         and new.assignee_id is not null and new.assignee_id is distinct from v_uid then
        raise exception 'only managers can assign others' using errcode = '42501';
      end if;
    end if;
    if new.assignee_id is not null and not public.is_team_member(new.project_id, new.assignee_id) then
      raise exception 'assignee_not_on_team' using errcode = '22023';
    end if;
    if new.milestone_id is not null and not exists
       (select 1 from public.milestones m where m.id = new.milestone_id and m.project_id = new.project_id) then
      raise exception 'milestone_other_project' using errcode = '22023';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.assignee_id is distinct from old.assignee_id and new.assignee_id is not null
     and not public.is_team_member(new.project_id, new.assignee_id) then
    raise exception 'assignee_not_on_team' using errcode = '22023';
  end if;
  if new.milestone_id is distinct from old.milestone_id and new.milestone_id is not null and not exists
     (select 1 from public.milestones m where m.id = new.milestone_id and m.project_id = new.project_id) then
    raise exception 'milestone_other_project' using errcode = '22023';
  end if;

  if public.is_client_write() then
    v_mgr := public.can_manage_project(old.project_id);
    if not v_mgr then
      select array_agg(k) into v_diff
        from jsonb_object_keys(to_jsonb(new)) k
        where to_jsonb(new) -> k is distinct from to_jsonb(old) -> k
          and k not in ('updated_at', 'done_at', 'done_by');
      if v_diff is not null and exists (
           select 1 from unnest(v_diff) k where k not in ('status','assignee_id','title','description','due_on')) then
        raise exception 'managers only' using errcode = '42501';
      end if;
      -- claim / release only for yourself
      if new.assignee_id is distinct from old.assignee_id
         and not ((old.assignee_id is null and new.assignee_id = v_uid)
               or (old.assignee_id = v_uid and new.assignee_id is null)) then
        raise exception 'only managers can reassign' using errcode = '42501';
      end if;
      if (new.title is distinct from old.title or new.description is distinct from old.description
          or new.due_on is distinct from old.due_on) and old.created_by is distinct from v_uid then
        raise exception 'only the creator or a manager can edit details' using errcode = '42501';
      end if;
      if new.status is distinct from old.status
         and not (old.assignee_id = v_uid or old.created_by = v_uid
                  or (old.assignee_id is null and public.is_team_member(old.project_id))) then
        raise exception 'only the assignee can change status' using errcode = '42501';
      end if;
    end if;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'done' then
      new.done_at := now();
      new.done_by := v_uid;
    else
      new.done_at := null;
      new.done_by := null;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
-- caps and rate limits live in a definer trigger (check_rate_limit is not callable by clients)
create or replace function public.tasks_rl()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.tasks where project_id = new.project_id) >= 200 then
      raise exception 'too_many_tasks' using errcode = '22023';
    end if;
    perform public.check_rate_limit_scaled('task', 30, interval '1 hour');
  else
    perform public.check_rate_limit_scaled('task_edit', 60, interval '1 hour');
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_a_rl on public.tasks;
create trigger tasks_a_rl
  before insert or update on public.tasks
  for each row execute function public.tasks_rl();

drop trigger if exists tasks_guard on public.tasks;
create trigger tasks_guard
  before insert or update on public.tasks
  for each row execute function public.tasks_guard();

-- Contribution upsert / revoke helpers (internal)
create or replace function public.ledger_credit(
  p_project uuid, p_user uuid, p_kind text, p_source uuid, p_discipline smallint, p_weight smallint, p_note text default null
)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if p_user is null then
    return;
  end if;
  insert into public.contributions (project_id, user_id, kind, source_id, discipline_id, weight, note, created_by)
    values (p_project, p_user, p_kind, p_source, p_discipline, p_weight, p_note, auth.uid())
    on conflict (kind, source_id, user_id) do update set revoked_at = null;
end;
$$;
revoke execute on function public.ledger_credit(uuid, uuid, text, uuid, smallint, smallint, text) from public, anon, authenticated;

create or replace function public.ledger_revoke(p_kind text, p_source uuid)
returns void
language sql
security definer set search_path = public
as $$
  update public.contributions set revoked_at = now()
  where kind = p_kind and source_id = p_source and revoked_at is null;
$$;
revoke execute on function public.ledger_revoke(text, uuid) from public, anon, authenticated;

create or replace function public.contributions_after_change()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.revoked_at is null then
      update public.users set contribution_count = contribution_count + 1 where id = new.user_id;
    end if;
  elsif (old.revoked_at is null) is distinct from (new.revoked_at is null) then
    update public.users
      set contribution_count = greatest(contribution_count + (case when new.revoked_at is null then 1 else -1 end), 0)
      where id = new.user_id;
  end if;
  return null;
end;
$$;
drop trigger if exists contributions_after_change on public.contributions;
create trigger contributions_after_change
  after insert or update of revoked_at on public.contributions
  for each row execute function public.contributions_after_change();

-- accepted answer -> ledger
create or replace function public.ledger_on_accept()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare p public.posts%rowtype;
begin
  if old.accepted_post_id is not null then
    perform public.ledger_revoke('answer_accepted', old.accepted_post_id);
  end if;
  if new.accepted_post_id is not null then
    select * into p from public.posts where id = new.accepted_post_id;
    if found and p.author_id is distinct from new.author_id then       -- self-accept earns nothing
      perform public.ledger_credit(new.project_id, p.author_id, 'answer_accepted', p.id,
                                   p.lens_discipline_id, 3::smallint, null);
    end if;
  end if;
  return null;
end;
$$;
drop trigger if exists ledger_on_accept on public.threads;
create trigger ledger_on_accept
  after update of accepted_post_id on public.threads
  for each row when (new.accepted_post_id is distinct from old.accepted_post_id)
  execute function public.ledger_on_accept();

-- task done -> ledger (+ timeline row)
create or replace function public.ledger_on_task()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    perform public.ledger_credit(new.project_id, new.assignee_id, 'task_done', new.id,
                                 new.discipline_id, 2::smallint, left(new.title, 280));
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
drop trigger if exists ledger_on_task on public.tasks;
create trigger ledger_on_task
  after update of status on public.tasks
  for each row execute function public.ledger_on_task();

-- project updates: counters, feed row, ledger
create or replace function public.project_updates_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.milestone_id is not null and not exists
     (select 1 from public.milestones m where m.id = new.milestone_id and m.project_id = new.project_id) then
    raise exception 'milestone_other_project' using errcode = '22023';
  end if;
  perform public.check_rate_limit_scaled('project_update', 6, interval '1 day');
  return new;
end;
$$;
drop trigger if exists project_updates_before_insert on public.project_updates;
create trigger project_updates_before_insert
  before insert on public.project_updates
  for each row execute function public.project_updates_before_insert();

create or replace function public.project_updates_before_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_client_write() and (new.body is distinct from old.body or new.title is distinct from old.title) then
    new.edited_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists project_updates_before_update on public.project_updates;
create trigger project_updates_before_update
  before update on public.project_updates
  for each row execute function public.project_updates_before_update();

create or replace function public.project_updates_after_change()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.projects
      set update_count = update_count + 1, last_update_at = new.created_at,
          updated_at = greatest(updated_at, new.created_at)
      where id = new.project_id;
    perform public.ledger_credit(new.project_id, new.author_id, 'update_posted', new.id, null, 1::smallint,
                                 left(new.title, 280));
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
drop trigger if exists project_updates_after_change on public.project_updates;
create trigger project_updates_after_change
  after insert or delete on public.project_updates
  for each row execute function public.project_updates_after_change();

revoke execute on function
  public.project_links_before_insert(), public.milestones_before_write(), public.milestones_after_done(),
  public.tasks_guard(), public.tasks_rl(), public.contributions_after_change(), public.ledger_on_accept(),
  public.ledger_on_task(), public.project_updates_before_insert(), public.project_updates_before_update(),
  public.project_updates_after_change()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. RPCs and views
-- ---------------------------------------------------------------------------

-- Managers credit someone else for work done off-platform (design review, field work...).
create or replace function public.add_contribution(
  p_project_id uuid, p_user_id uuid, p_note text, p_weight smallint default 2, p_discipline_slug text default null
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
  if p_user_id = auth.uid() then
    raise exception 'cannot_credit_self' using errcode = '22023';
  end if;
  if not public.is_team_member(p_project_id, p_user_id) then
    raise exception 'user_not_on_team' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) = 0 then
    raise exception 'note_required' using errcode = '22023';
  end if;
  perform public.check_rate_limit_scaled('credit', 20, interval '1 day');
  select id into v_disc from public.disciplines where slug = p_discipline_slug;
  perform public.ledger_credit(p_project_id, p_user_id, 'manual', gen_random_uuid(), v_disc,
                               least(greatest(p_weight, 1), 10)::smallint, left(btrim(p_note), 280));
end;
$$;
revoke execute on function public.add_contribution(uuid, uuid, text, smallint, text) from public, anon;
grant execute on function public.add_contribution(uuid, uuid, text, smallint, text) to authenticated;

-- Per-project leaderboard of active (non-revoked) credit.
create or replace view public.project_contributors
with (security_invoker = true) as
select c.project_id, c.user_id,
       count(*) as contributions,
       sum(c.weight)::int as weight_total,
       max(c.created_at) as last_contribution_at
from public.contributions c
where c.revoked_at is null
group by c.project_id, c.user_id;
grant select on public.project_contributors to anon, authenticated;
grant select on public.project_contributors to service_role;
