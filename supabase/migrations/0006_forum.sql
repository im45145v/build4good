-- 0006 (proposed): the forum. Threads, posts, reactions, follows, bookmarks,
-- mentions, edit history, and the safe migration of flat `comments` into posts.
--
-- Depends on 0005 (users.trust_level, disclaimers, can_participate, rl helpers).
-- Re-runnable: every object is IF NOT EXISTS / OR REPLACE / DROP IF EXISTS.
--
-- Mental model
--   project 1--* threads 1--* posts      (posts nest ONE level: reply -> nested reply)
--   thread.type  discussion | question | critique_request | expert_wanted | resource | update | retro
--   post.lens    the discipline a contributor is speaking from ("as a lawyer ...")
--   reactions    helpful | insightful | needs_evidence | thanks   (no downvotes, by design)
--   Visibility   hidden_at (moderation) and deleted_at (author tombstone), as in 0004.

-- ---------------------------------------------------------------------------
-- 1. Interim helper (0007 redefines it to include team_members)
-- ---------------------------------------------------------------------------

create or replace function public.is_team_member(p_project_id uuid, p_uid uuid default auth.uid())
returns boolean
language plpgsql stable security definer set search_path = public
as $$
begin
  return exists (select 1 from public.projects p where p.id = p_project_id and p.proposer_id = p_uid)
      or exists (select 1 from public.project_roles r where r.project_id = p_project_id and r.user_id = p_uid);
end;
$$;
revoke execute on function public.is_team_member(uuid, uuid) from public;
grant execute on function public.is_team_member(uuid, uuid) to anon, authenticated;

-- Structured post fields (all optional). Keys are whitelisted, values are short
-- strings / numbers / booleans or arrays of short strings, total size capped.
-- The UI picks which keys to show per thread type; the DB only bounds the shape.
create or replace function public.structured_ok(p jsonb)
returns boolean
language sql immutable
as $$
  select p is not null
     and jsonb_typeof(p) = 'object'
     and pg_column_size(p) <= 8192
     and not exists (
       select 1 from jsonb_each(p) kv
       where kv.key <> all (array['strengths','concerns','suggestions','next_steps','assumptions',
               'evidence','sources','jurisdiction','risk_level','confidence','effort','applies_to',
               'advice_given','kind_of_resource','url'])
          or not (
            (jsonb_typeof(kv.value) in ('string','number','boolean')
               and char_length(kv.value::text) <= 600)
            or (jsonb_typeof(kv.value) = 'array' and jsonb_array_length(kv.value) <= 10
                and not exists (
                  select 1 from jsonb_array_elements(kv.value) e
                  where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') > 400))
          ));
$$;

-- ---------------------------------------------------------------------------
-- 2. Project counters used by the forum
-- ---------------------------------------------------------------------------

alter table public.projects
  add column if not exists thread_count int not null default 0,
  add column if not exists follower_count int not null default 0;
grant select (thread_count, follower_count) on public.projects to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.threads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  author_id uuid references public.users(id) on delete set null,
  type text not null default 'discussion'
    check (type in ('discussion','question','critique_request','expert_wanted','resource','update','retro')),
  title text not null check (char_length(btrim(title)) between 3 and 200),
  pinned boolean not null default false,
  locked boolean not null default false,
  resolved_at timestamptz,
  resolved_by uuid references public.users(id) on delete set null,
  accepted_post_id uuid,                                   -- FK added below (circular)
  is_legacy boolean not null default false,                -- holds imported flat comments
  reply_count int not null default 0,                      -- visible, non-OP posts
  follower_count int not null default 0,
  last_post_at timestamptz not null default now(),
  last_post_by uuid references public.users(id) on delete set null,
  hidden_at timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 500),
  hidden_by uuid references public.users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- keyset listing per project: (last_post_at desc, id desc)
create index if not exists threads_project_activity_idx
  on public.threads (project_id, last_post_at desc, id desc)
  where hidden_at is null and deleted_at is null;
create index if not exists threads_project_type_idx
  on public.threads (project_id, type, last_post_at desc) where hidden_at is null and deleted_at is null;
create index if not exists threads_global_activity_idx
  on public.threads (last_post_at desc, id desc) where hidden_at is null and deleted_at is null;
create index if not exists threads_author_idx on public.threads (author_id);
create index if not exists threads_hidden_idx on public.threads (hidden_at) where hidden_at is not null;
create unique index if not exists threads_one_legacy_per_project
  on public.threads (project_id) where is_legacy;
alter table public.threads enable row level security;

create table if not exists public.thread_wanted_disciplines (
  thread_id uuid not null references public.threads(id) on delete cascade,
  discipline_id smallint not null references public.disciplines(id) on delete cascade,
  primary key (thread_id, discipline_id)
);
create index if not exists thread_wanted_disc_idx on public.thread_wanted_disciplines (discipline_id);
alter table public.thread_wanted_disciplines enable row level security;

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,   -- denormalised; trigger-forced
  author_id uuid references public.users(id) on delete set null,
  parent_id uuid references public.posts(id) on delete cascade,
  is_op boolean not null default false,
  kind text not null default 'discussion'
    check (kind in ('discussion','answer','suggestion','critique','resource')),
  lens_discipline_id smallint references public.disciplines(id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  structured jsonb not null default '{}'::jsonb check (public.structured_ok(structured)),
  disclaimer_version text references public.disclaimers(version),
  edited_at timestamptz,
  edit_count smallint not null default 0,
  reply_count int not null default 0,                      -- direct children (visible)
  helpful_count int not null default 0,
  insightful_count int not null default 0,
  needs_evidence_count int not null default 0,
  thanks_count int not null default 0,
  hidden_at timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 500),
  hidden_by uuid references public.users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  check (not (is_op and parent_id is not null))
);
create unique index if not exists posts_one_op_per_thread on public.posts (thread_id) where is_op;
create index if not exists posts_thread_idx on public.posts (thread_id, created_at, id);
create index if not exists posts_parent_idx on public.posts (parent_id) where parent_id is not null;
create index if not exists posts_author_idx on public.posts (author_id, created_at desc);
create index if not exists posts_project_idx on public.posts (project_id, created_at desc);
create index if not exists posts_hidden_idx on public.posts (hidden_at) where hidden_at is not null;
alter table public.posts enable row level security;

alter table public.threads
  drop constraint if exists threads_accepted_post_fk,
  add constraint threads_accepted_post_fk
    foreign key (accepted_post_id) references public.posts(id) on delete set null;

create table if not exists public.post_revisions (
  id bigint generated always as identity primary key,
  post_id uuid not null references public.posts(id) on delete cascade,
  revision int not null,
  body text not null,
  structured jsonb not null default '{}'::jsonb,
  lens_discipline_id smallint,
  edited_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (post_id, revision)
);
alter table public.post_revisions enable row level security;

create table if not exists public.reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('helpful','insightful','needs_evidence','thanks')),
  counts_for_rep boolean not null default false,           -- decided at insert time (trigger)
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);
create index if not exists reactions_user_idx on public.reactions (user_id, created_at desc);
alter table public.reactions enable row level security;

create table if not exists public.project_follows (
  user_id uuid not null references public.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, project_id)
);
create index if not exists project_follows_project_idx on public.project_follows (project_id);
alter table public.project_follows enable row level security;

create table if not exists public.thread_follows (
  user_id uuid not null references public.users(id) on delete cascade,
  thread_id uuid not null references public.threads(id) on delete cascade,
  muted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, thread_id)
);
create index if not exists thread_follows_thread_idx on public.thread_follows (thread_id) where not muted;
alter table public.thread_follows enable row level security;

-- Polymorphic and private. Orphans are harmless (join drops them), so no FK.
create table if not exists public.bookmarks (
  user_id uuid not null references public.users(id) on delete cascade,
  item_type text not null check (item_type in ('project','thread','post','need')),
  item_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);
create index if not exists bookmarks_user_idx on public.bookmarks (user_id, created_at desc);
alter table public.bookmarks enable row level security;

create table if not exists public.mentions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  mentioned_user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, mentioned_user_id)
);
create index if not exists mentions_user_idx on public.mentions (mentioned_user_id, created_at desc);
alter table public.mentions enable row level security;

-- ---------------------------------------------------------------------------
-- 4. Visibility helpers (RLS building blocks)
-- ---------------------------------------------------------------------------

-- True when the caller may see the thread. Used by posts / reactions policies.
-- Runs as definer to avoid RLS recursion, so it re-implements the rules.
create or replace function public.can_see_thread(p_thread_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.threads t
    join public.projects p on p.id = t.project_id
    where t.id = p_thread_id
      and (p.hidden_at is null or public.is_admin() or p.proposer_id = auth.uid())
      and (
        (t.hidden_at is null and t.deleted_at is null)
        or public.is_moderator()
        or (t.author_id = auth.uid() and t.deleted_at is null)
      )
  );
$$;
revoke execute on function public.can_see_thread(uuid) from public;
grant execute on function public.can_see_thread(uuid) to anon, authenticated;

create or replace function public.can_see_post(p_post_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.posts po
    where po.id = p_post_id
      and public.can_see_thread(po.thread_id)
      and (po.hidden_at is null or po.author_id = auth.uid() or public.is_moderator())
  );
$$;
revoke execute on function public.can_see_post(uuid) from public;
grant execute on function public.can_see_post(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Row Level Security + grants
-- ---------------------------------------------------------------------------

-- threads: public read of visible threads in visible projects. Authors see their
-- own hidden thread (so they learn it was held). No direct insert/delete: RPCs.
-- NOTE: the SELECT policies of threads and posts are written inline (no per-row function
-- call) on purpose: a volatile-looking SECURITY DEFINER call in a policy blocks index
-- scans and costs a lookup per row. The helper functions below are used for WRITE checks.
drop policy if exists "visible threads are readable" on public.threads;
create policy "visible threads are readable" on public.threads
  for select using (
    exists (select 1 from public.projects p where p.id = project_id)         -- projects RLS: hidden projects excluded
    and (
      (hidden_at is null and deleted_at is null)
      or (select public.is_moderator())
      or (author_id = (select auth.uid()) and deleted_at is null)));
drop policy if exists "authors and managers edit threads" on public.threads;
create policy "authors and managers edit threads" on public.threads
  for update to authenticated
  using (deleted_at is null and (author_id = (select auth.uid())
          or public.can_manage_project(project_id) or (select public.is_moderator())))
  with check (author_id = (select auth.uid())
          or public.can_manage_project(project_id) or (select public.is_moderator()));
revoke all on public.threads from anon, authenticated;
grant select on public.threads to anon, authenticated;
grant update (title) on public.threads to authenticated;      -- state changes go through RPCs
grant all on public.threads to service_role;

drop policy if exists "wanted disciplines are readable" on public.thread_wanted_disciplines;
create policy "wanted disciplines are readable" on public.thread_wanted_disciplines
  for select using (public.can_see_thread(thread_id));
revoke all on public.thread_wanted_disciplines from anon, authenticated;
grant select on public.thread_wanted_disciplines to anon, authenticated;
grant all on public.thread_wanted_disciplines to service_role;
-- written by create_thread() only

-- posts
drop policy if exists "visible posts are readable" on public.posts;
create policy "visible posts are readable" on public.posts
  for select using (
    exists (select 1 from public.threads t where t.id = thread_id)           -- threads RLS (and projects RLS) apply
    and (hidden_at is null
         or author_id = (select auth.uid())
         or (select public.is_moderator())));
drop policy if exists "participants write their own posts" on public.posts;
create policy "participants write their own posts" on public.posts
  for insert to authenticated
  with check (author_id = (select auth.uid())
              and public.can_participate()
              and public.can_see_thread(thread_id));
drop policy if exists "authors edit their own posts" on public.posts;
create policy "authors edit their own posts" on public.posts
  for update to authenticated
  using (author_id = (select auth.uid()) and hidden_at is null and deleted_at is null
         and public.can_participate())
  with check (author_id = (select auth.uid()));
revoke all on public.posts from anon, authenticated;
grant select on public.posts to anon, authenticated;
grant insert (thread_id, author_id, parent_id, kind, lens_discipline_id, body, structured)
  on public.posts to authenticated;
grant update (body, structured, lens_discipline_id) on public.posts to authenticated;
grant all on public.posts to service_role;

-- revisions: author and moderators only
drop policy if exists "authors and moderators read revisions" on public.post_revisions;
create policy "authors and moderators read revisions" on public.post_revisions
  for select to authenticated
  using ((select public.is_moderator())
         or exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid())));
revoke all on public.post_revisions from anon, authenticated;
grant select on public.post_revisions to authenticated;
grant all on public.post_revisions to service_role;

-- reactions: public read (visible posts), own insert/delete, never on your own post
drop policy if exists "reactions are readable" on public.reactions;
create policy "reactions are readable" on public.reactions
  for select using (public.can_see_post(post_id));
drop policy if exists "users add their own reactions" on public.reactions;
create policy "users add their own reactions" on public.reactions
  for insert to authenticated
  with check (user_id = (select auth.uid())
              and public.can_participate()
              and public.can_see_post(post_id)
              and not exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid())));
drop policy if exists "users remove their own reactions" on public.reactions;
create policy "users remove their own reactions" on public.reactions
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.reactions from anon, authenticated;
grant select on public.reactions to anon, authenticated;
grant insert (post_id, user_id, kind), delete on public.reactions to authenticated;
grant all on public.reactions to service_role;

-- follows / bookmarks: strictly private to the owner
drop policy if exists "owners read project follows" on public.project_follows;
create policy "owners read project follows" on public.project_follows
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "owners follow projects" on public.project_follows;
create policy "owners follow projects" on public.project_follows
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id));
drop policy if exists "owners unfollow projects" on public.project_follows;
create policy "owners unfollow projects" on public.project_follows
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.project_follows from anon, authenticated;
grant select, delete on public.project_follows to authenticated;
grant insert (user_id, project_id) on public.project_follows to authenticated;
grant all on public.project_follows to service_role;

drop policy if exists "owners read thread follows" on public.thread_follows;
create policy "owners read thread follows" on public.thread_follows
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "owners follow threads" on public.thread_follows;
create policy "owners follow threads" on public.thread_follows
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_see_thread(thread_id));
drop policy if exists "owners mute threads" on public.thread_follows;
create policy "owners mute threads" on public.thread_follows
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "owners unfollow threads" on public.thread_follows;
create policy "owners unfollow threads" on public.thread_follows
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.thread_follows from anon, authenticated;
grant select, delete on public.thread_follows to authenticated;
grant insert (user_id, thread_id, muted), update (muted) on public.thread_follows to authenticated;
grant all on public.thread_follows to service_role;

drop policy if exists "owners manage bookmarks" on public.bookmarks;
create policy "owners manage bookmarks" on public.bookmarks
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.bookmarks from anon, authenticated;
grant select, delete on public.bookmarks to authenticated;
grant insert (user_id, item_type, item_id) on public.bookmarks to authenticated;
grant all on public.bookmarks to service_role;

drop policy if exists "mentions are readable" on public.mentions;
create policy "mentions are readable" on public.mentions
  for select using (public.can_see_post(post_id));
revoke all on public.mentions from anon, authenticated;
grant select on public.mentions to anon, authenticated;
grant all on public.mentions to service_role;

-- Legacy comment inserts must respect sanctions too (0004 policy did not).
drop policy if exists "users write their own comments" on public.comments;
create policy "users write their own comments"
  on public.comments for insert to authenticated
  with check (
    auth.uid() = user_id
    and public.can_participate()
    and exists (select 1 from public.projects p where p.id = project_id)
  );

-- ---------------------------------------------------------------------------
-- 6. Write-path triggers: posts
-- ---------------------------------------------------------------------------

create or replace function public.posts_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  t public.threads%rowtype;
  par public.posts%rowtype;
  v_hidden timestamptz;
  v_level smallint;
  v_links int;
  v_skip boolean := coalesce(current_setting('app.skip_post_guards', true), '') = 'on';
begin
  select * into t from public.threads where id = new.thread_id;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  new.project_id := t.project_id;                       -- never trust the client value
  new.body := btrim(regexp_replace(new.body, '[\x00-\x08\x0B\x0C\x0E-\x1F]', '', 'g'));

  if v_skip then
    return new;                                         -- migration / comment sync only
  end if;

  if auth.uid() is not null then
    if new.author_id is distinct from auth.uid() then
      raise exception 'author_mismatch' using errcode = '42501';
    end if;
    if not public.can_participate() then
      raise exception 'participation_restricted' using errcode = '42501';
    end if;
  end if;

  select p.hidden_at into v_hidden from public.projects p where p.id = t.project_id;
  if (t.hidden_at is not null or t.deleted_at is not null or v_hidden is not null)
     and not public.is_moderator() then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if t.locked and not (public.can_manage_project(t.project_id) or public.is_moderator()) then
    raise exception 'thread_locked' using errcode = 'TL001';
  end if;

  if new.parent_id is not null then
    select * into par from public.posts where id = new.parent_id;
    if not found or par.thread_id <> new.thread_id or par.parent_id is not null
       or par.is_op or par.hidden_at is not null or par.deleted_at is not null then
      raise exception 'invalid_parent' using errcode = '22023';   -- one level of nesting, same thread
    end if;
  end if;
  if new.kind = 'answer' and (new.parent_id is not null or new.is_op
      or t.type not in ('question','expert_wanted','critique_request')) then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;

  -- professional lens => stamp the disclaimer version that was shown
  if new.lens_discipline_id is not null then
    if (select d.is_professional from public.disciplines d where d.id = new.lens_discipline_id) then
      new.disclaimer_version := public.current_disclaimer_version('advice');
    end if;
  end if;

  -- anti-spam ---------------------------------------------------------------
  perform public.check_rate_limit_scaled('post', 20, interval '1 hour');
  perform public.check_rate_limit_scaled('post_burst', 4, interval '1 minute');

  if exists (select 1 from public.posts x
             where x.author_id = new.author_id and x.created_at > now() - interval '1 day'
               and md5(x.body) = md5(new.body)) then
    raise exception 'duplicate_post' using errcode = 'SP002';
  end if;

  v_level := public.trust_level_of(new.author_id);
  select count(*) into v_links from regexp_matches(new.body, 'https?://', 'gi');
  if v_level = 0 and v_links > 2 and new.hidden_at is null then
    -- hold for moderator review instead of rejecting: the author still sees it
    new.hidden_at := now();
    new.hidden_reason := 'auto: held for review (new account, multiple links)';
  end if;
  if v_links > 10 then
    raise exception 'too_many_links' using errcode = 'SP001';
  end if;
  return new;
end;
$$;
drop trigger if exists posts_before_insert on public.posts;
create trigger posts_before_insert
  before insert on public.posts
  for each row execute function public.posts_before_insert();

-- Edits: client-write guard (invoker) + revision writer (definer), in that order.
create or replace function public.posts_a_guard_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_client_write() then
    return new;
  end if;
  -- 'search' is the generated tsvector added in 0010: it changes whenever body does.
  if (to_jsonb(new) - 'body' - 'structured' - 'lens_discipline_id' - 'search')
     is distinct from (to_jsonb(old) - 'body' - 'structured' - 'lens_discipline_id' - 'search') then
    raise exception 'only body, structured and lens may be edited' using errcode = '42501';
  end if;
  if new.body is distinct from old.body or new.structured is distinct from old.structured then
    if exists (select 1 from public.threads t where t.id = old.thread_id and t.locked)
       and not (public.can_manage_project(old.project_id) or public.is_moderator()) then
      raise exception 'thread_locked' using errcode = 'TL001';
    end if;
  end if;
  if new.lens_discipline_id is distinct from old.lens_discipline_id and new.lens_discipline_id is not null
     and (select d.is_professional from public.disciplines d where d.id = new.lens_discipline_id) then
    new.disclaimer_version := public.current_disclaimer_version('advice');
  end if;
  return new;
end;
$$;
drop trigger if exists posts_a_guard_update on public.posts;
create trigger posts_a_guard_update
  before update on public.posts
  for each row execute function public.posts_a_guard_update();

create or replace function public.posts_b_revision()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.body is distinct from old.body or new.structured is distinct from old.structured
     or new.lens_discipline_id is distinct from old.lens_discipline_id then
    perform public.check_rate_limit('post_edit', 40, interval '1 hour');   -- definer: invoker triggers cannot call it
    new.body := btrim(regexp_replace(new.body, '[\x00-\x08\x0B\x0C\x0E-\x1F]', '', 'g'));
    insert into public.post_revisions (post_id, revision, body, structured, lens_discipline_id, edited_by)
      values (old.id, old.edit_count + 1, old.body, old.structured, old.lens_discipline_id, auth.uid());
    new.edit_count := old.edit_count + 1;
    new.edited_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists posts_b_revision on public.posts;
create trigger posts_b_revision
  before update on public.posts
  for each row execute function public.posts_b_revision();

-- Counters. "Visible" = not hidden and not deleted.
create or replace function public.posts_after_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare v_visible boolean := new.hidden_at is null and new.deleted_at is null;
begin
  if v_visible then
    update public.threads
      set reply_count = reply_count + (case when new.is_op then 0 else 1 end),
          last_post_at = greatest(last_post_at, new.created_at),
          last_post_by = case when new.created_at >= last_post_at then new.author_id else last_post_by end,
          updated_at = now()
      where id = new.thread_id;
    if new.parent_id is not null then
      update public.posts set reply_count = reply_count + 1 where id = new.parent_id;
    end if;
    if new.author_id is not null then
      update public.users set post_count = post_count + 1 where id = new.author_id;
    end if;
    update public.projects set updated_at = greatest(updated_at, new.created_at) where id = new.project_id;
  end if;
  -- author follows the thread they write in (can be muted later)
  if new.author_id is not null and not new.is_op and v_visible then
    insert into public.thread_follows (user_id, thread_id) values (new.author_id, new.thread_id)
      on conflict do nothing;
  end if;
  return null;
end;
$$;
drop trigger if exists posts_after_insert on public.posts;
create trigger posts_after_insert
  after insert on public.posts
  for each row execute function public.posts_after_insert();

create or replace function public.posts_after_visibility()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_was boolean := old.hidden_at is null and old.deleted_at is null;
  v_is boolean := new.hidden_at is null and new.deleted_at is null;
  v_d int;
begin
  if v_was = v_is then
    return null;
  end if;
  v_d := case when v_is then 1 else -1 end;
  update public.threads
    set reply_count = greatest(reply_count + (case when new.is_op then 0 else v_d end), 0)
    where id = new.thread_id;
  if new.parent_id is not null then
    update public.posts set reply_count = greatest(reply_count + v_d, 0) where id = new.parent_id;
  end if;
  if new.author_id is not null then
    update public.users set post_count = greatest(post_count + v_d, 0) where id = new.author_id;
  end if;
  return null;
end;
$$;
drop trigger if exists posts_after_visibility on public.posts;
create trigger posts_after_visibility
  after update of hidden_at, deleted_at on public.posts
  for each row execute function public.posts_after_visibility();

-- @mentions: parsed from the body, capped, never self, resolved against users.handle.
create or replace function public.posts_extract_mentions()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.hidden_at is not null or new.deleted_at is not null then
    return null;
  end if;
  insert into public.mentions (post_id, mentioned_user_id)
    select new.id, u.id
    from public.users u
    where u.handle in (
        select lower(m[1])
        from regexp_matches(new.body, '(?:^|[^a-zA-Z0-9_@/.-])@([a-zA-Z0-9][a-zA-Z0-9_-]{2,29})', 'g') as m
        limit 10)
      and u.id is distinct from new.author_id
    on conflict (post_id, mentioned_user_id) do nothing;
  return null;
end;
$$;
drop trigger if exists posts_extract_mentions_ins on public.posts;
create trigger posts_extract_mentions_ins
  after insert on public.posts
  for each row execute function public.posts_extract_mentions();
drop trigger if exists posts_extract_mentions_upd on public.posts;
create trigger posts_extract_mentions_upd
  after update of body, hidden_at on public.posts
  for each row execute function public.posts_extract_mentions();

-- ---------------------------------------------------------------------------
-- 7. Write-path triggers: threads, reactions, follows
-- ---------------------------------------------------------------------------

create or replace function public.threads_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and public.is_client_write() then
    if (to_jsonb(new) - 'title' - 'updated_at' - 'search') is distinct from (to_jsonb(old) - 'title' - 'updated_at' - 'search') then
      raise exception 'only the title may be edited directly' using errcode = '42501';
    end if;
    if new.title is distinct from old.title then
      new.updated_at := now();
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists threads_guard on public.threads;
create trigger threads_guard
  before update on public.threads
  for each row execute function public.threads_guard();

-- title edits are rate limited here (definer) because check_rate_limit is not callable by clients
create or replace function public.threads_rl()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.title is distinct from old.title then
    perform public.check_rate_limit('thread_edit', 20, interval '1 hour');
  end if;
  return new;
end;
$$;
drop trigger if exists threads_rl on public.threads;
create trigger threads_rl
  before update of title on public.threads
  for each row execute function public.threads_rl();

create or replace function public.threads_after_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.hidden_at is null and new.deleted_at is null then
    update public.projects set thread_count = thread_count + 1 where id = new.project_id;
  end if;
  if new.author_id is not null then
    insert into public.thread_follows (user_id, thread_id) values (new.author_id, new.id) on conflict do nothing;
  end if;
  if not new.is_legacy and new.hidden_at is null and not public.activity_log_suppressed() then
    insert into public.activity_log (project_id, actor_id, action, meta)
      values (new.project_id, new.author_id, 'thread_created',
              jsonb_build_object('thread_id', new.id, 'type', new.type));
  end if;
  return null;
end;
$$;
drop trigger if exists threads_after_insert on public.threads;
create trigger threads_after_insert
  after insert on public.threads
  for each row execute function public.threads_after_insert();

create or replace function public.threads_after_update()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_was boolean := old.hidden_at is null and old.deleted_at is null;
  v_is boolean := new.hidden_at is null and new.deleted_at is null;
  v_old_author uuid;
  v_new_author uuid;
begin
  if v_was <> v_is then
    update public.projects
      set thread_count = greatest(thread_count + (case when v_is then 1 else -1 end), 0)
      where id = new.project_id;
  end if;

  if new.accepted_post_id is distinct from old.accepted_post_id then
    select author_id into v_old_author from public.posts where id = old.accepted_post_id;
    select author_id into v_new_author from public.posts where id = new.accepted_post_id;
    -- self-accepted answers do not build reputation
    if v_old_author is not null and v_old_author is distinct from new.author_id then
      update public.users set accepted_answer_count = greatest(accepted_answer_count - 1, 0)
        where id = v_old_author;
    end if;
    if v_new_author is not null and v_new_author is distinct from new.author_id then
      update public.users set accepted_answer_count = accepted_answer_count + 1 where id = v_new_author;
    end if;
    if new.accepted_post_id is not null and not public.activity_log_suppressed() then
      insert into public.activity_log (project_id, actor_id, action, meta)
        values (new.project_id, auth.uid(), 'answer_accepted',
                jsonb_build_object('thread_id', new.id, 'post_id', new.accepted_post_id,
                                   'answer_author_id', v_new_author));
    end if;
  end if;
  return null;
end;
$$;
drop trigger if exists threads_after_update on public.threads;
create trigger threads_after_update
  after update on public.threads
  for each row execute function public.threads_after_update();

-- at most 3 pinned threads per project
create or replace function public.threads_pin_cap()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.pinned and (tg_op = 'INSERT' or not old.pinned) then
    if (select count(*) from public.threads where project_id = new.project_id and pinned and id <> new.id) >= 3 then
      raise exception 'too_many_pinned' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists threads_pin_cap on public.threads;
create trigger threads_pin_cap
  before insert or update of pinned on public.threads
  for each row execute function public.threads_pin_cap();

create or replace function public.reactions_before_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare v_author uuid;
begin
  select author_id into v_author from public.posts where id = new.post_id;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if v_author is not distinct from new.user_id then
    raise exception 'cannot_react_to_own_post' using errcode = '22023';
  end if;
  perform public.check_rate_limit_scaled('react', 60, interval '1 hour');
  -- only established members' helpful/insightful reactions build reputation
  new.counts_for_rep := new.kind in ('helpful', 'insightful')
                        and public.trust_level_of(new.user_id) >= 1 and v_author is not null;
  return new;
end;
$$;
drop trigger if exists reactions_before_insert on public.reactions;
create trigger reactions_before_insert
  before insert on public.reactions
  for each row execute function public.reactions_before_insert();

create or replace function public.reactions_after_change()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  r public.reactions%rowtype := case when tg_op = 'INSERT' then new else old end;
  v_d int := case when tg_op = 'INSERT' then 1 else -1 end;
  v_author uuid;
begin
  update public.posts
    set helpful_count        = greatest(helpful_count        + case when r.kind = 'helpful'        then v_d else 0 end, 0),
        insightful_count     = greatest(insightful_count     + case when r.kind = 'insightful'     then v_d else 0 end, 0),
        needs_evidence_count = greatest(needs_evidence_count + case when r.kind = 'needs_evidence' then v_d else 0 end, 0),
        thanks_count         = greatest(thanks_count         + case when r.kind = 'thanks'         then v_d else 0 end, 0)
    where id = r.post_id
    returning author_id into v_author;
  if r.counts_for_rep and v_author is not null then
    update public.users set helpful_received_count = greatest(helpful_received_count + v_d, 0)
      where id = v_author;
  end if;
  return null;
end;
$$;
drop trigger if exists reactions_after_change on public.reactions;
create trigger reactions_after_change
  after insert or delete on public.reactions
  for each row execute function public.reactions_after_change();

create or replace function public.project_follows_count()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.projects set follower_count = follower_count + 1 where id = new.project_id;
  else
    update public.projects set follower_count = greatest(follower_count - 1, 0) where id = old.project_id;
  end if;
  return null;
end;
$$;
drop trigger if exists project_follows_count on public.project_follows;
create trigger project_follows_count
  after insert or delete on public.project_follows
  for each row execute function public.project_follows_count();

create or replace function public.thread_follows_count()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.threads set follower_count = follower_count + 1 where id = new.thread_id;
  else
    update public.threads set follower_count = greatest(follower_count - 1, 0) where id = old.thread_id;
  end if;
  return null;
end;
$$;
drop trigger if exists thread_follows_count on public.thread_follows;
create trigger thread_follows_count
  after insert or delete on public.thread_follows
  for each row execute function public.thread_follows_count();

revoke execute on function
  public.posts_before_insert(), public.posts_a_guard_update(), public.posts_b_revision(),
  public.posts_after_insert(), public.posts_after_visibility(), public.posts_extract_mentions(),
  public.threads_guard(), public.threads_rl(), public.threads_after_insert(), public.threads_after_update(),
  public.threads_pin_cap(), public.reactions_before_insert(), public.reactions_after_change(),
  public.project_follows_count(), public.thread_follows_count()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. RPCs
-- ---------------------------------------------------------------------------

-- Atomically creates a thread + its opening post (+ wanted disciplines).
-- SQLSTATEs: 42501 auth/permission, NF001 not found, 22023 invalid input,
-- RL001 rate limited (from check_rate_limit), SP00x spam heuristics.
create or replace function public.create_thread(
  p_project_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_lens_discipline_id smallint default null,
  p_structured jsonb default '{}'::jsonb,
  p_wanted_discipline_slugs text[] default '{}'
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_proj public.projects%rowtype;
  v_thread uuid;
  v_wanted smallint[];
  v_post public.posts%rowtype;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if not public.can_participate() then
    raise exception 'participation_restricted' using errcode = '42501';
  end if;
  select * into v_proj from public.projects where id = p_project_id;
  if not found or (v_proj.hidden_at is not null and not public.is_admin() and v_proj.proposer_id is distinct from v_uid) then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if p_type in ('update', 'retro') and not (public.is_team_member(p_project_id) or public.is_moderator()) then
    raise exception 'team_only_thread_type' using errcode = '42501';
  end if;
  select coalesce(array_agg(d.id), '{}') into v_wanted
    from public.disciplines d where d.slug = any (coalesce(p_wanted_discipline_slugs, '{}'));
  if cardinality(v_wanted) > 3 then
    raise exception 'too_many_wanted_disciplines' using errcode = '22023';
  end if;
  if p_type = 'expert_wanted' and cardinality(v_wanted) = 0 then
    raise exception 'expert_wanted_needs_discipline' using errcode = '22023';
  end if;

  perform public.check_rate_limit_scaled('thread', 3, interval '1 day');

  insert into public.threads (project_id, author_id, type, title)
    values (p_project_id, v_uid, p_type, btrim(p_title))
    returning id into v_thread;

  insert into public.posts (thread_id, author_id, is_op, kind, lens_discipline_id, body, structured)
    values (v_thread, v_uid, true, 'discussion', p_lens_discipline_id, p_body, coalesce(p_structured, '{}'))
    returning * into v_post;

  if v_post.hidden_at is not null then      -- held by the spam heuristic: hold the thread too
    update public.threads set hidden_at = v_post.hidden_at, hidden_reason = v_post.hidden_reason where id = v_thread;
  end if;

  insert into public.thread_wanted_disciplines (thread_id, discipline_id)
    select v_thread, unnest(v_wanted) on conflict do nothing;
  return v_thread;
end;
$$;
revoke execute on function public.create_thread(uuid, text, text, text, smallint, jsonb, text[]) from public, anon;
grant execute on function public.create_thread(uuid, text, text, text, smallint, jsonb, text[]) to authenticated;

-- Author tombstones their own reply; the old text is kept as a revision.
create or replace function public.delete_post(p_post_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare p public.posts%rowtype;
begin
  select * into p from public.posts where id = p_post_id;
  if not found or p.author_id is distinct from auth.uid() then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if p.is_op then
    raise exception 'use_delete_thread' using errcode = '22023';
  end if;
  update public.posts set body = '[deleted]', structured = '{}'::jsonb, deleted_at = now()
    where id = p_post_id and deleted_at is null;
end;
$$;
revoke execute on function public.delete_post(uuid) from public, anon;
grant execute on function public.delete_post(uuid) to authenticated;

-- Soft-delete a thread. Authors may do it while nobody has replied; otherwise ask a moderator.
create or replace function public.delete_thread(p_thread_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare t public.threads%rowtype;
begin
  select * into t from public.threads where id = p_thread_id;
  if not found or not (t.author_id = auth.uid() or public.is_moderator()) then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if t.author_id = auth.uid() and not public.is_moderator() and t.reply_count > 0 then
    raise exception 'thread_has_replies' using errcode = '22023';
  end if;
  update public.threads set deleted_at = now() where id = p_thread_id and deleted_at is null;
end;
$$;
revoke execute on function public.delete_thread(uuid) from public, anon;
grant execute on function public.delete_thread(uuid) to authenticated;

-- pin / lock: project managers and moderators
create or replace function public.set_thread_state(p_thread_id uuid, p_pinned boolean default null, p_locked boolean default null)
returns void
language plpgsql
security definer set search_path = public
as $$
declare t public.threads%rowtype;
begin
  select * into t from public.threads where id = p_thread_id;
  if not found or not (public.can_manage_project(t.project_id) or public.is_moderator()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.threads
    set pinned = coalesce(p_pinned, pinned), locked = coalesce(p_locked, locked), updated_at = now()
    where id = p_thread_id;
end;
$$;
revoke execute on function public.set_thread_state(uuid, boolean, boolean) from public, anon;
grant execute on function public.set_thread_state(uuid, boolean, boolean) to authenticated;

-- resolve without an accepted answer (author / manager / moderator)
create or replace function public.resolve_thread(p_thread_id uuid, p_resolved boolean default true)
returns void
language plpgsql
security definer set search_path = public
as $$
declare t public.threads%rowtype;
begin
  select * into t from public.threads where id = p_thread_id;
  if not found or not (t.author_id = auth.uid() or public.can_manage_project(t.project_id) or public.is_moderator()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.threads
    set resolved_at = case when p_resolved then coalesce(resolved_at, now()) else null end,
        resolved_by = case when p_resolved then auth.uid() else null end,
        accepted_post_id = case when p_resolved then accepted_post_id else null end,
        updated_at = now()
    where id = p_thread_id;
end;
$$;
revoke execute on function public.resolve_thread(uuid, boolean) from public, anon;
grant execute on function public.resolve_thread(uuid, boolean) to authenticated;

-- mark a reply as the accepted answer (question / expert_wanted / critique_request only)
create or replace function public.accept_post(p_post_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  p public.posts%rowtype;
  t public.threads%rowtype;
begin
  select * into p from public.posts where id = p_post_id;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  select * into t from public.threads where id = p.thread_id for update;
  if not (t.author_id = auth.uid() or public.can_manage_project(t.project_id) or public.is_moderator()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if t.type not in ('question', 'expert_wanted', 'critique_request') then
    raise exception 'thread_not_answerable' using errcode = '22023';
  end if;
  if p.is_op or p.parent_id is not null or p.hidden_at is not null or p.deleted_at is not null then
    raise exception 'post_not_acceptable' using errcode = '22023';
  end if;
  update public.threads
    set accepted_post_id = p_post_id, resolved_at = coalesce(resolved_at, now()),
        resolved_by = auth.uid(), updated_at = now()
    where id = t.id;
end;
$$;
revoke execute on function public.accept_post(uuid) from public, anon;
grant execute on function public.accept_post(uuid) to authenticated;

-- Idempotent toggle, like toggle_upvote (0004). SECURITY INVOKER: RLS applies.
create or replace function public.toggle_reaction(p_post_id uuid, p_kind text)
returns table(reacted boolean, helpful int, insightful int, needs_evidence int, thanks int)
language plpgsql
security invoker set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_inserted boolean;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_kind not in ('helpful', 'insightful', 'needs_evidence', 'thanks') then
    raise exception 'invalid reaction' using errcode = '22023';
  end if;
  if not exists (select 1 from public.posts where id = p_post_id) then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  insert into public.reactions (post_id, user_id, kind) values (p_post_id, v_uid, p_kind)
    on conflict (post_id, user_id, kind) do nothing;
  v_inserted := found;
  if not v_inserted then
    delete from public.reactions where post_id = p_post_id and user_id = v_uid and kind = p_kind;
  end if;
  return query
    select v_inserted, p.helpful_count, p.insightful_count, p.needs_evidence_count, p.thanks_count
    from public.posts p where p.id = p_post_id;
end;
$$;
revoke execute on function public.toggle_reaction(uuid, text) from public, anon;
grant execute on function public.toggle_reaction(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Migrating flat `comments` into posts
-- ---------------------------------------------------------------------------
-- Decision: CONVERT, but keep `comments` fully readable and writable during the
-- cut-over.
--   1. One "legacy" thread per project that has comments (is_legacy = true).
--   2. Every comment becomes a top-level post with the SAME id (so existing
--      flags with item_type = 'comment' keep resolving, and hidden state/reason
--      are carried over). is_suggestion -> kind 'suggestion'.
--   3. Sync triggers mirror comments -> posts (insert, hide/unhide, delete) so a
--      not-yet-redeployed app keeps working during a rolling deploy.
--   4. Cut-over: app reads/writes posts. After one release, a later migration
--      (0011, not included) drops the sync triggers and renames comments to
--      comments_legacy. Rollback before that point is just dropping this file's
--      objects: comments is never modified.
-- Imports bypass spam guards and notifications via app.skip_post_guards /
-- app.skip_notifications (trusted server-side paths only).

create or replace function public.legacy_thread_for(p_project_id uuid)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_id uuid;
  v_first timestamptz;
  v_prev text := coalesce(current_setting('app.skip_post_guards', true), '');
  v_prev_log text := coalesce(current_setting('app.skip_activity_log', true), '');
begin
  select id into v_id from public.threads where project_id = p_project_id and is_legacy;
  if v_id is not null then
    return v_id;
  end if;
  select least(min(c.created_at), min(p.created_at)) into v_first
    from public.projects p left join public.comments c on c.project_id = p.id
    where p.id = p_project_id;
  perform set_config('app.skip_post_guards', 'on', true);
  perform set_config('app.skip_activity_log', 'on', true);
  insert into public.threads (project_id, author_id, type, title, is_legacy, created_at, updated_at, last_post_at)
    values (p_project_id, null, 'discussion', 'Earlier comments', true,
            coalesce(v_first, now()), coalesce(v_first, now()), coalesce(v_first, now()))
    on conflict (project_id) where is_legacy do nothing
    returning id into v_id;
  if v_id is null then
    select id into v_id from public.threads where project_id = p_project_id and is_legacy;
  else
    insert into public.posts (thread_id, author_id, is_op, kind, body, created_at)
      values (v_id, null, true, 'discussion',
              'Comments posted before threaded discussions existed are collected here.',
              coalesce(v_first, now()))
      on conflict do nothing;
  end if;
  perform set_config('app.skip_post_guards', v_prev, true);
  perform set_config('app.skip_activity_log', v_prev_log, true);
  return v_id;
end;
$$;
revoke execute on function public.legacy_thread_for(uuid) from public, anon, authenticated;

create or replace function public.import_comment_as_post(p_comment_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  c public.comments%rowtype;
  v_thread uuid;
  v_prev text := coalesce(current_setting('app.skip_post_guards', true), '');
  v_prev_n text := coalesce(current_setting('app.skip_notifications', true), '');
begin
  select * into c from public.comments where id = p_comment_id;
  if not found then
    return;
  end if;
  v_thread := public.legacy_thread_for(c.project_id);
  perform set_config('app.skip_post_guards', 'on', true);
  perform set_config('app.skip_notifications', 'on', true);
  insert into public.posts (id, thread_id, author_id, kind, body, created_at, hidden_at, hidden_reason)
    values (c.id, v_thread, c.user_id,
            case when c.is_suggestion then 'suggestion' else 'discussion' end,
            c.body, c.created_at, c.hidden_at, c.hidden_reason)
    on conflict (id) do nothing;
  perform set_config('app.skip_post_guards', v_prev, true);
  perform set_config('app.skip_notifications', v_prev_n, true);
end;
$$;
revoke execute on function public.import_comment_as_post(uuid) from public, anon, authenticated;

-- one-off backfill (idempotent: re-running imports nothing new)
do $$
declare r record;
begin
  for r in select id from public.comments order by created_at, id loop
    perform public.import_comment_as_post(r.id);
  end loop;
end $$;

-- ongoing mirror (comments -> posts) until the app cuts over
create or replace function public.comments_sync_to_posts()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.import_comment_as_post(new.id);
  elsif tg_op = 'UPDATE' then
    if new.hidden_at is distinct from old.hidden_at or new.hidden_reason is distinct from old.hidden_reason then
      update public.posts set hidden_at = new.hidden_at, hidden_reason = new.hidden_reason where id = new.id;
    end if;
  elsif tg_op = 'DELETE' then
    update public.posts set body = '[deleted]', structured = '{}'::jsonb, deleted_at = now()
      where id = old.id and deleted_at is null;
  end if;
  return null;
end;
$$;
drop trigger if exists comments_sync_to_posts on public.comments;
create trigger comments_sync_to_posts
  after insert or update of hidden_at, hidden_reason or delete on public.comments
  for each row execute function public.comments_sync_to_posts();
revoke execute on function public.comments_sync_to_posts() from public, anon, authenticated;
