-- M3: lifecycle, project roles, activity log, Discord webhook
-- (features / tech_stack columns already exist from 0002.)

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.project_roles (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  granted_by uuid references public.users(id) on delete set null,
  role text not null check (role in ('maintainer', 'fact_editor')),
  granted_at timestamptz not null default now(),
  unique (project_id, user_id, role)
);

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  actor_id uuid references public.users(id) on delete set null,
  action text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index activity_log_project_created_idx
  on public.activity_log (project_id, created_at desc);

create index project_roles_project_idx on public.project_roles (project_id);

-- The Discord webhook URL lives on the project but is never exposed through
-- PostgREST: the column is revoked below and only reachable via SECURITY
-- DEFINER functions that check project management rights.
alter table public.projects add column if not exists discord_webhook_url text;

-- ---------------------------------------------------------------------------
-- Permission helpers (server-side source of truth)
-- ---------------------------------------------------------------------------

create or replace function public.is_project_proposer(p_project_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.projects p
    where p.id = p_project_id and p.proposer_id = auth.uid()
  );
$$;

create or replace function public.has_project_role(p_project_id uuid, p_role text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.project_roles r
    where r.project_id = p_project_id
      and r.user_id = auth.uid()
      and r.role = p_role
  );
$$;

create or replace function public.can_manage_project(p_project_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_project_proposer(p_project_id)
      or public.has_project_role(p_project_id, 'maintainer')
      or public.is_admin();
$$;

create or replace function public.can_edit_factsheet(p_project_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.can_manage_project(p_project_id)
      or public.has_project_role(p_project_id, 'fact_editor');
$$;

create or replace function public.project_webhook(p_project_id uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when public.can_manage_project(p_project_id)
      then (select p.discord_webhook_url from public.projects p where p.id = p_project_id)
    else null
  end;
$$;

create or replace function public.set_project_webhook(p_project_id uuid, p_url text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.can_manage_project(p_project_id) then
    raise exception 'not allowed to manage this project';
  end if;
  update public.projects
    set discord_webhook_url = nullif(btrim(p_url), '')
    where id = p_project_id;
end;
$$;

-- Anyone signed in may revive an archived project, becoming its maintainer.
-- Guarded here so the project_roles insert policy stays restrictive.
create or replace function public.continue_project(p_project_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if not exists (
    select 1 from public.projects
    where id = p_project_id and status = 'archived'
  ) then
    raise exception 'project is not archived';
  end if;

  insert into public.project_roles (project_id, user_id, granted_by, role)
    values (p_project_id, auth.uid(), auth.uid(), 'maintainer')
    on conflict (project_id, user_id, role) do nothing;

  update public.projects set status = 'active' where id = p_project_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.project_roles enable row level security;
alter table public.activity_log enable row level security;

create policy "project roles are publicly readable"
  on public.project_roles for select using (true);

create policy "managers grant project roles"
  on public.project_roles for insert to authenticated
  with check (
    public.can_manage_project(project_id)
    and granted_by = auth.uid()
  );

create policy "activity is publicly readable"
  on public.activity_log for select using (true);

create policy "users write activity as themselves"
  on public.activity_log for insert to authenticated
  with check (actor_id = auth.uid());

-- Maintainers / fact editors / proposer / admins may update a project.
-- Which *fields* each role may change is enforced in the server actions.
create policy "fact sheet editors can update projects"
  on public.projects for update to authenticated
  using (public.can_edit_factsheet(id))
  with check (public.can_edit_factsheet(id));

-- Close the M1 gap: profiles were created without RLS. Public read is fine,
-- but writes must be limited to the owner.
alter table public.users enable row level security;

create policy "profiles are publicly readable"
  on public.users for select using (true);

create policy "users update their own profile"
  on public.users for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

revoke truncate, references, trigger on public.users from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Column privileges: discord_webhook_url is never selectable/updatable directly
-- ---------------------------------------------------------------------------

revoke select on public.projects from anon, authenticated;
grant select (
  id, slug, title, summary, body, status, features, tech_stack, help_needed,
  existing_repo_url, discord_channel_request, proposer_id, upvote_count,
  featured, created_at, updated_at
) on public.projects to anon, authenticated;

revoke insert on public.projects from anon, authenticated;
grant insert (
  slug, title, summary, body, status, features, tech_stack, help_needed,
  existing_repo_url, discord_channel_request, proposer_id, upvote_count,
  featured, created_at, updated_at
) on public.projects to authenticated;

revoke update on public.projects from anon, authenticated;
grant update (
  title, summary, body, status, features, tech_stack, help_needed,
  existing_repo_url, discord_channel_request, updated_at
) on public.projects to authenticated;

-- ---------------------------------------------------------------------------
-- Grants for new tables / functions
-- ---------------------------------------------------------------------------

grant select on public.project_roles, public.activity_log to anon, authenticated;
grant insert on public.project_roles, public.activity_log to authenticated;
grant all on public.project_roles, public.activity_log to service_role;

grant execute on function
  public.is_project_proposer(uuid),
  public.has_project_role(uuid, text),
  public.can_manage_project(uuid),
  public.can_edit_factsheet(uuid),
  public.project_webhook(uuid),
  public.set_project_webhook(uuid, text)
  to anon, authenticated;

grant execute on function public.continue_project(uuid) to authenticated;