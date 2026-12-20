-- M2: Ideas & discussion — projects directory, tags, upvotes, comments, flags

-- Admin flag on profiles (used for server-side admin checks)
alter table public.users
  add column if not exists is_admin boolean not null default false;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select u.is_admin from public.users u where u.id = auth.uid()), false);
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  summary varchar(500) not null,
  body text not null default '',
  status text not null default 'idea'
    check (status in ('idea', 'needs-repo', 'active', 'sponsored', 'shipped', 'archived', 'paused')),
  features text[] not null default '{}',
  tech_stack text[] not null default '{}',
  help_needed text[] not null default '{}',
  existing_repo_url text,
  discord_channel_request text,
  proposer_id uuid references public.users(id) on delete set null,
  upvote_count int not null default 0,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_updated_at_idx on public.projects (updated_at desc);
create index projects_featured_idx on public.projects (featured) where featured;

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  label text not null,
  is_curated boolean not null default true
);

create table public.project_tags (
  project_id uuid not null references public.projects(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (project_id, tag_id)
);

create table public.tag_requests (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  user_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table public.upvotes (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  body text not null,
  is_suggestion boolean not null default false,
  created_at timestamptz not null default now()
);

create index comments_project_created_idx on public.comments (project_id, created_at desc);

create table public.flags (
  id uuid primary key default gen_random_uuid(),
  item_type text not null check (item_type in ('project', 'comment')),
  item_id uuid not null,
  user_id uuid not null references public.users(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Keep projects.upvote_count in sync with the upvotes table.
create or replace function public.bump_upvote_count()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.projects
      set upvote_count = upvote_count + 1
      where id = new.project_id;
  elsif tg_op = 'DELETE' then
    update public.projects
      set upvote_count = greatest(upvote_count - 1, 0)
      where id = old.project_id;
  end if;
  return null;
end;
$$;

create trigger upvotes_count_change
  after insert or delete on public.upvotes
  for each row execute function public.bump_upvote_count();

-- A new comment counts as activity, so the directory's "latest activity" stays honest.
create or replace function public.touch_project_on_comment()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  update public.projects set updated_at = now() where id = new.project_id;
  return new;
end;
$$;

create trigger comments_touch_project
  after insert on public.comments
  for each row execute function public.touch_project_on_comment();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.projects enable row level security;
alter table public.tags enable row level security;
alter table public.project_tags enable row level security;
alter table public.tag_requests enable row level security;
alter table public.upvotes enable row level security;
alter table public.comments enable row level security;
alter table public.flags enable row level security;

-- projects: public read, only the proposer may write
create policy "projects are publicly readable"
  on public.projects for select using (true);

create policy "users can propose projects"
  on public.projects for insert to authenticated
  with check (auth.uid() = proposer_id);

create policy "proposers can update their projects"
  on public.projects for update to authenticated
  using (auth.uid() = proposer_id)
  with check (auth.uid() = proposer_id);

create policy "proposers can delete their projects"
  on public.projects for delete to authenticated
  using (auth.uid() = proposer_id);

-- tags: public read, admins manage
create policy "tags are publicly readable"
  on public.tags for select using (true);

create policy "admins manage tags"
  on public.tags for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- project_tags: public read, project proposer manages
create policy "project tags are publicly readable"
  on public.project_tags for select using (true);

create policy "proposers add tags to their projects"
  on public.project_tags for insert to authenticated
  with check (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.proposer_id = auth.uid()
    )
  );

create policy "proposers remove tags from their projects"
  on public.project_tags for delete to authenticated
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_id and p.proposer_id = auth.uid()
    )
  );

-- tag_requests: public read, users create their own, admins triage
create policy "tag requests are publicly readable"
  on public.tag_requests for select using (true);

create policy "users request tags"
  on public.tag_requests for insert to authenticated
  with check (auth.uid() = user_id);

create policy "admins update tag requests"
  on public.tag_requests for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- upvotes: public read, users manage their own (unique per user per project via PK)
create policy "upvotes are publicly readable"
  on public.upvotes for select using (true);

create policy "users add their own upvotes"
  on public.upvotes for insert to authenticated
  with check (auth.uid() = user_id);

create policy "users remove their own upvotes"
  on public.upvotes for delete to authenticated
  using (auth.uid() = user_id);

-- comments: public read, users write their own
create policy "comments are publicly readable"
  on public.comments for select using (true);

create policy "users write their own comments"
  on public.comments for insert to authenticated
  with check (auth.uid() = user_id);

create policy "users delete their own comments"
  on public.comments for delete to authenticated
  using (auth.uid() = user_id);

-- flags: users create their own
create policy "flags are publicly readable"
  on public.flags for select using (true);

create policy "users create their own flags"
  on public.flags for insert to authenticated
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;
grant select on
  public.projects, public.tags, public.project_tags, public.tag_requests,
  public.upvotes, public.comments, public.flags
  to anon, authenticated;
grant insert, update, delete on
  public.projects, public.tags, public.project_tags, public.tag_requests,
  public.upvotes, public.comments, public.flags
  to authenticated;
grant all on
  public.projects, public.tags, public.project_tags, public.tag_requests,
  public.upvotes, public.comments, public.flags
  to service_role;