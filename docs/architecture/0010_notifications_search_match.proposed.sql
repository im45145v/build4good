-- 0010 (proposed): notifications, feed read-model, full-text search, skill matching.
--
-- Depends on 0005..0009. Re-runnable.
--
-- Strategy notes
--   * Notifications are rows (in-app). Fan-out happens in triggers but is always
--     CAPPED (200 followers per post, 25 matched members per need). Anything that
--     needs more should move to a queue (Cloudflare Queues -> service-role RPC).
--   * Feed = "fan-out on read": activity_log (already written by triggers, see
--     0004/0006-0008) is the event stream; `feed_events` decorates it and
--     `my_feed()` filters it by the caller's follows / teams / skills. There is
--     NO per-user feed table to keep in sync. `hot_threads_mv` is the one
--     materialised piece (ranking), refreshed by cron.
--   * Search is Postgres FTS (tsvector + GIN) with websearch_to_tsquery, so user
--     input can never raise a syntax error.

-- ---------------------------------------------------------------------------
-- 1. Notifications
-- ---------------------------------------------------------------------------

create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null check (type in (
    'reply', 'mention', 'offer_received', 'offer_decided', 'need_match', 'thread_match',
    'answer_accepted', 'endorsement', 'team_joined', 'moderation')),
  actor_id uuid references public.users(id) on delete set null,
  project_id uuid references public.projects(id) on delete cascade,
  thread_id uuid references public.threads(id) on delete cascade,
  post_id uuid references public.posts(id) on delete cascade,
  need_id uuid references public.project_needs(id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 2048),
  dedupe_key text,
  count int not null default 1,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, id desc);
create index if not exists notifications_unread_idx on public.notifications (user_id, id desc) where read_at is null;
-- one UNREAD grouped notification per (user, dedupe_key); reading it starts a new group
create unique index if not exists notifications_dedupe_idx
  on public.notifications (user_id, dedupe_key) where read_at is null and dedupe_key is not null;
alter table public.notifications enable row level security;

create table if not exists public.notification_prefs (
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null check (type in (
    'reply', 'mention', 'offer_received', 'offer_decided', 'need_match', 'thread_match',
    'answer_accepted', 'endorsement', 'team_joined', 'moderation')),
  in_app boolean not null default true,
  email boolean not null default false,
  primary key (user_id, type)
);
alter table public.notification_prefs enable row level security;

drop policy if exists "owners read notifications" on public.notifications;
create policy "owners read notifications" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "owners mark notifications read" on public.notifications;
create policy "owners mark notifications read" on public.notifications
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "owners delete notifications" on public.notifications;
create policy "owners delete notifications" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;

drop policy if exists "owners manage notification prefs" on public.notification_prefs;
create policy "owners manage notification prefs" on public.notification_prefs
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.notification_prefs from anon, authenticated;
grant select, delete on public.notification_prefs to authenticated;
grant insert (user_id, type, in_app, email), update (in_app, email) on public.notification_prefs to authenticated;
grant all on public.notification_prefs to service_role;

-- Internal: the only writer of notifications.
create or replace function public.notify(
  p_user uuid, p_type text, p_actor uuid, p_project uuid default null, p_thread uuid default null,
  p_post uuid default null, p_need uuid default null, p_data jsonb default '{}'::jsonb,
  p_dedupe text default null
)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if p_user is null or p_user is not distinct from p_actor
     or coalesce(current_setting('app.skip_notifications', true), '') = 'on' then
    return;
  end if;
  if exists (select 1 from public.notification_prefs np
             where np.user_id = p_user and np.type = p_type and not np.in_app) then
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
revoke execute on function public.notify(uuid, text, uuid, uuid, uuid, uuid, uuid, jsonb, text)
  from public, anon, authenticated;

create or replace function public.mark_notifications_read(p_ids bigint[] default null)
returns int
language plpgsql
security invoker set search_path = public
as $$
declare n int;
begin
  update public.notifications set read_at = now()
    where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.mark_notifications_read(bigint[]) from public, anon;
grant execute on function public.mark_notifications_read(bigint[]) to authenticated;

create or replace function public.prune_notifications()
returns int
language plpgsql
security definer set search_path = public
as $$
declare n int;
begin
  delete from public.notifications
    where (read_at is not null and read_at < now() - interval '45 days')
       or created_at < now() - interval '180 days';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.prune_notifications() from public, anon, authenticated;
grant execute on function public.prune_notifications() to service_role;

-- ---------------------------------------------------------------------------
-- 2. Notification triggers
-- ---------------------------------------------------------------------------

-- replies: parent author, thread author, and thread followers (not muted), capped
create or replace function public.posts_notify()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  t public.threads%rowtype;
  v_parent_author uuid;
  r record;
begin
  if coalesce(current_setting('app.skip_notifications', true), '') = 'on' then
    return null;
  end if;
  if new.hidden_at is not null then
    -- held for review: tell the author (once) instead of the audience
    perform public.notify(new.author_id, 'moderation', null, new.project_id, new.thread_id, new.id, null,
                          jsonb_build_object('status', 'held', 'reason', new.hidden_reason),
                          'held:' || new.id);
    return null;
  end if;
  if new.is_op then
    return null;
  end if;
  select * into t from public.threads where id = new.thread_id;
  if new.parent_id is not null then
    select author_id into v_parent_author from public.posts where id = new.parent_id;
  end if;
  for r in
    select x.uid, bool_or(x.direct) as direct
    from (
      select v_parent_author as uid, true as direct
      union all select t.author_id, true
      union all (select f.user_id, false from public.thread_follows f
                 where f.thread_id = new.thread_id and not f.muted limit 200)
    ) x
    where x.uid is not null and x.uid is distinct from new.author_id
    group by x.uid
  loop
    perform public.notify(r.uid, 'reply', new.author_id, new.project_id, new.thread_id, new.id, null,
                          jsonb_build_object('direct', r.direct), 'thread:' || new.thread_id);
  end loop;
  return null;
end;
$$;
drop trigger if exists posts_notify on public.posts;
create trigger posts_notify
  after insert on public.posts
  for each row execute function public.posts_notify();

create or replace function public.mentions_notify()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare p public.posts%rowtype;
begin
  select * into p from public.posts where id = new.post_id;
  if p.hidden_at is null then
    perform public.notify(new.mentioned_user_id, 'mention', p.author_id, p.project_id, p.thread_id, p.id, null,
                          '{}'::jsonb, 'mention:' || p.id);
  end if;
  return null;
end;
$$;
drop trigger if exists mentions_notify on public.mentions;
create trigger mentions_notify
  after insert on public.mentions
  for each row execute function public.mentions_notify();

-- offers: managers hear about new offers; the offerer hears the decision
create or replace function public.offers_notify()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare r record;
begin
  if tg_op = 'INSERT' then
    for r in
      select p.proposer_id as uid from public.projects p where p.id = new.project_id
      union
      select pr.user_id from public.project_roles pr where pr.project_id = new.project_id and pr.role = 'maintainer'
    loop
      perform public.notify(r.uid, 'offer_received', new.user_id, new.project_id, null, null, new.need_id,
                            '{}'::jsonb, 'offer:' || new.need_id);
    end loop;
  elsif new.status in ('accepted', 'declined') and old.status = 'pending' then
    perform public.notify(new.user_id, 'offer_decided', new.decided_by, new.project_id, null, null, new.need_id,
                          jsonb_build_object('status', new.status), 'offer_decided:' || new.id);
  end if;
  return null;
end;
$$;
drop trigger if exists offers_notify on public.offers;
create trigger offers_notify
  after insert or update of status on public.offers
  for each row execute function public.offers_notify();

create or replace function public.team_members_notify()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.added_by is not null and new.added_by is distinct from new.user_id then
    perform public.notify(new.user_id, 'team_joined', new.added_by, new.project_id, null, null, null,
                          jsonb_build_object('role_label', new.role_label), 'team:' || new.project_id);
  end if;
  return null;
end;
$$;
drop trigger if exists team_members_notify on public.team_members;
create trigger team_members_notify
  after insert on public.team_members
  for each row execute function public.team_members_notify();

create or replace function public.threads_notify_accept()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare v_author uuid;
begin
  select author_id into v_author from public.posts where id = new.accepted_post_id;
  perform public.notify(v_author, 'answer_accepted', auth.uid(), new.project_id, new.id, new.accepted_post_id, null,
                        '{}'::jsonb, 'accepted:' || new.accepted_post_id);
  return null;
end;
$$;
drop trigger if exists threads_notify_accept on public.threads;
create trigger threads_notify_accept
  after update of accepted_post_id on public.threads
  for each row when (new.accepted_post_id is not null and new.accepted_post_id is distinct from old.accepted_post_id)
  execute function public.threads_notify_accept();

create or replace function public.endorsements_notify()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  perform public.notify(new.endorsee_id, 'endorsement', new.endorser_id, new.project_id, null, null, null,
                        jsonb_build_object('discipline_id', new.discipline_id), 'endorse:' || new.id);
  return null;
end;
$$;
drop trigger if exists endorsements_notify on public.endorsements;
create trigger endorsements_notify
  after insert on public.endorsements
  for each row execute function public.endorsements_notify();

create or replace function public.sanctions_notify()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  perform public.notify(new.user_id, 'moderation', null, null, null, null, null,
                        jsonb_build_object('status', new.kind, 'reason', left(new.reason, 300),
                                           'ends_at', new.ends_at),
                        'sanction:' || new.id);
  return null;
end;
$$;
drop trigger if exists sanctions_notify on public.user_sanctions;
create trigger sanctions_notify
  after insert on public.user_sanctions
  for each row execute function public.sanctions_notify();

-- moderators hid something of yours: say so (never reveals who reported)
create or replace function public.hidden_notify()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare v_author uuid; v_type text := tg_argv[0]; v_thread uuid; v_post uuid;
begin
  if new.hidden_at is not null and old.hidden_at is null and new.hidden_reason is not null then
    if v_type = 'thread' then
      v_author := new.author_id; v_thread := new.id;
    else
      v_author := new.author_id; v_thread := new.thread_id; v_post := new.id;
    end if;
    perform public.notify(v_author, 'moderation', null, new.project_id, v_thread, v_post, null,
                          jsonb_build_object('status', 'hidden', 'item_type', v_type, 'reason', new.hidden_reason),
                          'hidden:' || new.id);
  end if;
  return null;
end;
$$;
drop trigger if exists posts_hidden_notify on public.posts;
create trigger posts_hidden_notify
  after update of hidden_at on public.posts
  for each row execute function public.hidden_notify('post');
drop trigger if exists threads_hidden_notify on public.threads;
create trigger threads_hidden_notify
  after update of hidden_at on public.threads
  for each row execute function public.hidden_notify('thread');

-- ---------------------------------------------------------------------------
-- 3. Skill matching
-- ---------------------------------------------------------------------------
-- Score 0..100 for "how well does member U fit need N":
--   skills        0..45  weighted coverage of the need's skills by the member's level (required x2)
--   discipline    0..25  15 for any skill in the need's discipline, +2 per peer endorsement (max 10);
--                        when a need lists no skills the discipline part is scaled up to stand in
--   availability  0..20  open 10 / limited 5 / closed 0, + up to 10 for hours fit (5 if unknown)
--   credibility   0..10  trust ladder (3 / 6) + up to 4 for ledger contributions
-- Weights live in this one function so they are easy to tune; callers only rank.

create or replace function public.need_user_score(p_need_id uuid, p_user_id uuid)
returns numeric
language plpgsql stable security definer set search_path = public
as $$
declare
  n public.project_needs%rowtype;
  u public.users%rowtype;
  v_skill numeric := 0;
  v_disc numeric := 0;
  v_avail numeric := 0;
  v_cred numeric := 0;
  v_wsum numeric;
  v_has_disc boolean;
  v_endorse int;
begin
  select * into n from public.project_needs where id = p_need_id;
  select * into u from public.users where id = p_user_id;
  if n.id is null or u.id is null then
    return 0;
  end if;

  select coalesce(sum(case when ns.is_required then 2 else 1 end), 0),
         coalesce(sum((case when ns.is_required then 2 else 1 end) * coalesce(ms.level, 0) / 4.0), 0)
    into v_wsum, v_skill
    from public.need_skills ns
    left join public.member_skills ms on ms.skill_id = ns.skill_id and ms.user_id = p_user_id
    where ns.need_id = p_need_id;
  v_skill := case when v_wsum > 0 then 45 * v_skill / v_wsum else 0 end;

  select exists (select 1 from public.member_skills ms join public.skills s on s.id = ms.skill_id
                 where ms.user_id = p_user_id and s.discipline_id = n.discipline_id)
    into v_has_disc;
  select count(*) into v_endorse from public.endorsements e
    where e.endorsee_id = p_user_id and e.discipline_id = n.discipline_id;
  v_disc := (case when v_has_disc then 15 else 0 end) + least(v_endorse, 5) * 2;
  if v_wsum = 0 and v_has_disc then
    v_skill := 20;                       -- no listed skills: discipline fit stands in
  end if;

  v_avail := case u.availability when 'open' then 10 when 'limited' then 5 else 0 end
           + case when n.est_hours_week is null or u.availability_hours_week is null then 5
                  else 10 * least(u.availability_hours_week::numeric / n.est_hours_week, 1) end;

  v_cred := case when u.trust_level >= 2 then 6 when u.trust_level = 1 then 3 else 0 end
          + least(u.contribution_count, 10) * 0.4;

  return round(least(v_skill, 45) + least(v_disc, 25) + least(v_avail, 20) + least(v_cred, 10), 2);
end;
$$;
revoke execute on function public.need_user_score(uuid, uuid) from public, anon, authenticated;

-- Internal ranking used by the public RPC and by the need-posted notifier.
create or replace function public._match_people(p_need_id uuid, p_limit int)
returns table(user_id uuid, score numeric, matched_skills text[], discipline_overlap boolean,
              availability text, availability_hours_week smallint)
language sql stable security definer set search_path = public
as $$
  with n as (select * from public.project_needs where id = p_need_id),
  cand as (
    select u.id
    from public.users u, n
    where u.is_discoverable
      and u.availability <> 'closed'
      and u.id is distinct from n.created_by
      and not public.is_team_member(n.project_id, u.id)
      and not exists (select 1 from public.user_sanctions s
                      where s.user_id = u.id and s.kind in ('mute', 'suspend') and s.revoked_at is null
                        and (s.ends_at is null or s.ends_at > now()))
      and exists (
        select 1 from public.member_skills ms join public.skills s on s.id = ms.skill_id
        where ms.user_id = u.id
          and (s.discipline_id = n.discipline_id
               or ms.skill_id in (select ns.skill_id from public.need_skills ns where ns.need_id = n.id)))
  )
  select u.id, public.need_user_score(p_need_id, u.id) as score,
         coalesce((select array_agg(s.label order by s.label)
                   from public.need_skills ns
                   join public.member_skills ms on ms.skill_id = ns.skill_id and ms.user_id = u.id
                   join public.skills s on s.id = ns.skill_id
                   where ns.need_id = p_need_id), '{}'::text[]),
         exists (select 1 from public.member_skills ms join public.skills s on s.id = ms.skill_id, n
                 where ms.user_id = u.id and s.discipline_id = n.discipline_id),
         u.availability, u.availability_hours_week
  from cand c join public.users u on u.id = c.id
  order by score desc, u.contribution_count desc, u.created_at
  limit least(greatest(p_limit, 1), 100);
$$;
revoke execute on function public._match_people(uuid, int) from public, anon, authenticated;

-- Managers (and moderators) see who fits a need. Rate limited: it ranks real people.
create or replace function public.match_people_for_need(p_need_id uuid, p_limit int default 20)
returns table(user_id uuid, score numeric, matched_skills text[], discipline_overlap boolean,
              availability text, availability_hours_week smallint)
language plpgsql
security definer set search_path = public
as $$
declare v_project uuid;
begin
  select project_id into v_project from public.project_needs where id = p_need_id;
  if v_project is null or auth.uid() is null
     or not (public.can_manage_project(v_project) or public.is_moderator()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform public.check_rate_limit('match_people', 60, interval '1 hour');
  return query select * from public._match_people(p_need_id, p_limit);
end;
$$;
revoke execute on function public.match_people_for_need(uuid, int) from public, anon;
grant execute on function public.match_people_for_need(uuid, int) to authenticated;

-- "Needs that fit me". SECURITY DEFINER pinned to auth.uid() (need_user_score is internal),
-- so the visibility rules are restated here: open, not hidden, project not hidden/archived.
create or replace function public.match_needs_for_user(p_limit int default 20)
returns table(need_id uuid, project_id uuid, project_slug text, title text, discipline_id smallint,
              score numeric, matched_skills text[], urgency text, est_hours_week smallint)
language plpgsql stable security definer set search_path = public
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  return query
  select n.id, n.project_id, p.slug, n.title, n.discipline_id,
         public.need_user_score(n.id, v_uid) as score,
         coalesce((select array_agg(s.label order by s.label)
                   from public.need_skills ns
                   join public.member_skills ms on ms.skill_id = ns.skill_id and ms.user_id = v_uid
                   join public.skills s on s.id = ns.skill_id
                   where ns.need_id = n.id), '{}'::text[]),
         n.urgency, n.est_hours_week
  from public.project_needs n
  join public.projects p on p.id = n.project_id
  where n.status = 'open' and n.hidden_at is null and p.hidden_at is null
    and (n.expires_at is null or n.expires_at > now())
    and p.status <> 'archived'
    and n.created_by is distinct from v_uid
    and not public.is_team_member(n.project_id, v_uid)
    and not exists (select 1 from public.offers o
                    where o.need_id = n.id and o.user_id = v_uid and o.status in ('pending', 'accepted'))
    and (n.discipline_id in (select s.discipline_id from public.member_skills ms
                             join public.skills s on s.id = ms.skill_id where ms.user_id = v_uid)
         or exists (select 1 from public.need_skills ns
                    join public.member_skills ms on ms.skill_id = ns.skill_id and ms.user_id = v_uid
                    where ns.need_id = n.id))
  order by score desc, n.created_at desc, n.id
  limit least(greatest(p_limit, 1), 50);
end;
$$;
revoke execute on function public.match_needs_for_user(int) from public, anon;
grant execute on function public.match_needs_for_user(int) to authenticated;

-- A new need pings the best-fitting members (capped at 25, score >= 40).
create or replace function public.needs_notify_matches()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare r record;
begin
  if new.hidden_at is not null or new.status <> 'open' then
    return null;
  end if;
  for r in select m.user_id, m.score from public._match_people(new.id, 25) m where m.score >= 40 loop
    perform public.notify(r.user_id, 'need_match', new.created_by, new.project_id, null, null, new.id,
                          jsonb_build_object('score', r.score), 'need:' || new.id);
  end loop;
  return null;
end;
$$;
-- DEFERRED to commit so that create_need() has inserted need_skills by the time we score.
drop trigger if exists needs_notify_matches on public.project_needs;
create constraint trigger needs_notify_matches
  after insert on public.project_needs
  deferrable initially deferred
  for each row execute function public.needs_notify_matches();

-- A thread asking for a discipline ("expert wanted") pings up to 25 members with skills there.
-- The need_skills / wanted rows are inserted after the thread, so this hangs off the wanted row.
create or replace function public.thread_wanted_notify()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare t public.threads%rowtype; r record;
begin
  select * into t from public.threads where id = new.thread_id;
  if t.hidden_at is not null or t.deleted_at is not null then
    return null;
  end if;
  for r in
    select u.id as uid
    from public.users u
    join public.member_skills ms on ms.user_id = u.id
    join public.skills s on s.id = ms.skill_id and s.discipline_id = new.discipline_id
    where u.is_discoverable and u.availability <> 'closed' and u.id is distinct from t.author_id
    group by u.id
    order by max(ms.level) desc, u.contribution_count desc
    limit 25
  loop
    perform public.notify(r.uid, 'thread_match', t.author_id, t.project_id, t.id, null, null,
                          jsonb_build_object('discipline_id', new.discipline_id), 'wanted:' || t.id);
  end loop;
  return null;
end;
$$;
drop trigger if exists thread_wanted_notify on public.thread_wanted_disciplines;
create trigger thread_wanted_notify
  after insert on public.thread_wanted_disciplines
  for each row execute function public.thread_wanted_notify();

revoke execute on function
  public.posts_notify(), public.mentions_notify(), public.offers_notify(), public.team_members_notify(),
  public.threads_notify_accept(), public.endorsements_notify(), public.sanctions_notify(), public.hidden_notify(),
  public.needs_notify_matches(), public.thread_wanted_notify()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Full-text search
-- ---------------------------------------------------------------------------

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- array_to_string(text[], text) is only marked STABLE because it is polymorphic;
-- for text[] it is deterministic, so a thin IMMUTABLE wrapper is safe in generated columns.
create or replace function public.imm_join_text(p_arr text[])
returns text
language sql immutable parallel safe
as $$ select array_to_string(p_arr, ' ') $$;

alter table public.projects
  add column if not exists search tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('english', public.imm_join_text(tech_stack) || ' ' || public.imm_join_text(help_needed)), 'C') ||
    setweight(to_tsvector('english', coalesce(body, '')), 'D')
  ) stored;
create index if not exists projects_search_idx on public.projects using gin (search);
grant select (search) on public.projects to anon, authenticated;

alter table public.threads
  add column if not exists search tsvector generated always as (
    to_tsvector('english', coalesce(title, ''))) stored;
create index if not exists threads_search_idx on public.threads using gin (search);

alter table public.posts
  add column if not exists search tsvector generated always as (
    to_tsvector('english', coalesce(body, ''))) stored;
create index if not exists posts_search_idx on public.posts using gin (search);

alter table public.project_needs
  add column if not exists search tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'B')) stored;
create index if not exists project_needs_search_idx on public.project_needs using gin (search);

-- people: 'simple' config (names, handles and skills are not prose; no stemming surprises)
alter table public.users
  add column if not exists search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(handle, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(headline, '') || ' ' || coalesce(skill_labels, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(location, '') || ' ' || coalesce(bio, '')), 'C')
  ) stored;
create index if not exists users_search_idx on public.users using gin (search);
grant select (search) on public.users to anon, authenticated;

-- !! COMPATIBILITY FIX. 0004's projects_guard_update() compares to_jsonb(NEW) with
-- to_jsonb(OLD) for fact editors. A generated tsvector column changes whenever
-- tech_stack/body change, so without this redefinition every fact-editor save
-- would be rejected. Identical to 0004 except for `- 'search'`.
create or replace function public.projects_guard_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_client_write() then
    return new;
  end if;

  if not public.can_manage_project(old.id) then
    if (to_jsonb(new) - 'features' - 'tech_stack' - 'updated_at' - 'search')
       is distinct from
       (to_jsonb(old) - 'features' - 'tech_stack' - 'updated_at' - 'search') then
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
revoke execute on function public.projects_guard_update() from public, anon, authenticated;

-- typeahead (ILIKE / similarity) for @mention pickers and project title suggest
create index if not exists users_handle_trgm_idx on public.users using gin (handle extensions.gin_trgm_ops);
create index if not exists users_name_trgm_idx on public.users using gin (lower(name) extensions.gin_trgm_ops);
create index if not exists projects_title_trgm_idx on public.projects using gin (lower(title) extensions.gin_trgm_ops);

-- Unified search. SECURITY DEFINER with the PUBLIC visibility rules restated explicitly:
-- never returns hidden/deleted/held content (not even to its author or admins; they
-- reach their own items through their profile/project pages). Doing it set-wise instead
-- of through per-row RLS calls keeps broad queries fast (RLS-per-row measured 5 s for
-- 48k matching posts). Each branch keeps only its top (limit+offset) ranked rows before
-- the union, so cost is bounded by the GIN scan + ranking, not by the number of matches.
-- Offset is capped (rank has no stable keyset); the UI should refine, not page deep.
create or replace function public.search_all(
  p_query text, p_kinds text[] default null, p_limit int default 20, p_offset int default 0
)
returns table(kind text, id uuid, project_id uuid, project_slug text, title text,
              snippet text, rank real, created_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
declare
  v_en tsquery := websearch_to_tsquery('english', coalesce(p_query, ''));
  v_si tsquery := websearch_to_tsquery('simple', coalesce(p_query, ''));
  v_lim int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_off int := least(greatest(coalesce(p_offset, 0), 0), 200);
  v_top int;
  v_kinds text[] := coalesce(p_kinds, array['project', 'thread', 'post', 'need', 'person']);
begin
  if numnode(v_en) = 0 and numnode(v_si) = 0 then
    return;
  end if;
  v_top := v_lim + v_off;
  return query
  with hits as (
    (select 'project'::text k, p.id, p.id as pid, p.slug as pslug, p.title as t,
            p.summary as txt, ts_rank_cd(p.search, v_en)::real as r, p.created_at as c
     from public.projects p
     where 'project' = any (v_kinds) and p.hidden_at is null and p.search @@ v_en
     order by r desc limit v_top)
    union all
    (select 'thread', th.id, th.project_id, pr.slug, th.title, th.title,
            (ts_rank_cd(th.search, v_en) * 1.2)::real as r, th.created_at
     from public.threads th join public.projects pr on pr.id = th.project_id
     where 'thread' = any (v_kinds) and th.hidden_at is null and th.deleted_at is null
       and pr.hidden_at is null and th.search @@ v_en
     order by r desc limit v_top)
    union all
    (select 'post', po.id, po.project_id, pr.slug, th.title, po.body,
            ts_rank_cd(po.search, v_en)::real as r, po.created_at
     from public.posts po
     join public.threads th on th.id = po.thread_id
     join public.projects pr on pr.id = po.project_id
     where 'post' = any (v_kinds) and po.hidden_at is null and po.deleted_at is null
       and th.hidden_at is null and th.deleted_at is null and pr.hidden_at is null
       and po.search @@ v_en
     order by r desc limit v_top)
    union all
    (select 'need', n.id, n.project_id, pr.slug, n.title, n.description,
            (ts_rank_cd(n.search, v_en) * 1.1)::real as r, n.created_at
     from public.project_needs n join public.projects pr on pr.id = n.project_id
     where 'need' = any (v_kinds) and n.status = 'open' and n.hidden_at is null
       and pr.hidden_at is null and n.search @@ v_en
     order by r desc limit v_top)
    union all
    (select 'person', u.id, null::uuid, null::text, coalesce(u.name, u.handle),
            coalesce(u.headline, ''), ts_rank_cd(u.search, v_si)::real as r, u.created_at
     from public.users u
     where 'person' = any (v_kinds) and u.is_discoverable and u.search @@ v_si
     order by r desc limit v_top)
  ),
  page as (select * from hits order by r desc, c desc, id limit v_lim offset v_off)
  select page.k, page.id, page.pid, page.pslug, page.t,
         case when page.k = 'person' then page.txt
              else ts_headline('english', page.txt, v_en, 'MaxFragments=1, MaxWords=24, MinWords=8') end,
         page.r, page.c
  from page order by page.r desc, page.c desc, page.id;
end;
$$;
revoke execute on function public.search_all(text, text[], int, int) from public;
grant execute on function public.search_all(text, text[], int, int) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Feed read-model
-- ---------------------------------------------------------------------------

create index if not exists activity_log_feed_idx on public.activity_log (created_at desc, id desc)
  where action in ('project_created', 'status_changed', 'auto_promoted', 'thread_created',
                   'answer_accepted', 'need_posted', 'update_posted', 'offer_accepted', 'milestone_done');

-- Security invoker: the activity_log, threads, needs and updates RLS policies all apply,
-- so a hidden thread/need/update silently drops out of the feed.
create or replace view public.feed_events
with (security_invoker = true) as
select a.id, a.created_at, a.project_id, a.actor_id, a.action, a.meta,
       p.slug as project_slug, p.title as project_title,
       t.id as thread_id, t.title as thread_title, t.type as thread_type,
       n.id as need_id, n.title as need_title, n.discipline_id as need_discipline_id,
       u.id as update_id, u.title as update_title, u.kind as update_kind
from public.activity_log a
join public.projects p on p.id = a.project_id
left join public.threads t
  on a.action in ('thread_created', 'answer_accepted') and t.id = (a.meta ->> 'thread_id')::uuid
left join public.project_needs n
  on a.action = 'need_posted' and n.id = (a.meta ->> 'need_id')::uuid
left join public.project_updates u
  on a.action = 'update_posted' and u.id = (a.meta ->> 'update_id')::uuid
where a.action in ('project_created', 'status_changed', 'auto_promoted', 'thread_created',
                   'answer_accepted', 'need_posted', 'update_posted', 'offer_accepted', 'milestone_done')
  and (a.action not in ('thread_created', 'answer_accepted') or t.id is not null)
  and (a.action <> 'need_posted' or n.id is not null)
  and (a.action <> 'update_posted' or u.id is not null);
grant select on public.feed_events to anon, authenticated;
grant select on public.feed_events to service_role;

-- Personalised feed with keyset pagination: pass the last row's (created_at, id) back as the cursor.
--   scope 'following' (default): projects I follow or am on the team of, plus needs in my disciplines
--   scope 'all': everything public
create or replace function public.my_feed(
  p_limit int default 30, p_before_at timestamptz default null, p_before_id uuid default null,
  p_scope text default 'following'
)
returns setof public.feed_events
language sql stable security invoker set search_path = public
as $$
  select fe.*
  from public.feed_events fe
  where (p_before_at is null
         or (fe.created_at, fe.id) < (p_before_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
    and (p_scope = 'all'
         or fe.project_id in (select f.project_id from public.project_follows f where f.user_id = auth.uid())
         or fe.project_id in (select m.project_id from public.team_members m
                              where m.user_id = auth.uid() and m.left_at is null)
         or (fe.action = 'need_posted' and fe.need_discipline_id in (
               select s.discipline_id from public.member_skills ms
               join public.skills s on s.id = ms.skill_id where ms.user_id = auth.uid())))
  order by fe.created_at desc, fe.id desc
  limit least(greatest(p_limit, 1), 100);
$$;
revoke execute on function public.my_feed(int, timestamptz, uuid, text) from public;
grant execute on function public.my_feed(int, timestamptz, uuid, text) to anon, authenticated;

-- Ranking is the only materialised piece. Score ~ engagement / (age_hours + 2)^1.5
-- (reply x2 + reactions + followers). Refreshed every ~5 min by cron; the read
-- function joins live tables so hidden threads vanish immediately.
drop materialized view if exists public.hot_threads_mv;
create materialized view public.hot_threads_mv as
select t.id as thread_id, t.project_id,
       ((t.reply_count * 2 + t.follower_count + coalesce(r.reacts, 0))::float8
         / power(extract(epoch from (now() - t.last_post_at)) / 3600.0 + 2, 1.5)) as score,
       now() as computed_at
from public.threads t
join public.projects p on p.id = t.project_id
left join lateral (
  select sum(po.helpful_count + po.insightful_count + po.thanks_count) as reacts
  from public.posts po where po.thread_id = t.id
) r on true
where t.hidden_at is null and t.deleted_at is null and p.hidden_at is null
  and t.is_legacy = false and t.last_post_at > now() - interval '30 days';
create unique index hot_threads_mv_pk on public.hot_threads_mv (thread_id);
create index hot_threads_mv_score_idx on public.hot_threads_mv (score desc);
grant select on public.hot_threads_mv to anon, authenticated, service_role;

create or replace function public.refresh_hot_threads()
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  refresh materialized view concurrently public.hot_threads_mv;
end;
$$;
revoke execute on function public.refresh_hot_threads() from public, anon, authenticated;
grant execute on function public.refresh_hot_threads() to service_role;

create or replace function public.hot_threads(p_limit int default 20)
returns table(thread_id uuid, project_id uuid, project_slug text, title text, type text,
              reply_count int, last_post_at timestamptz, score float8)
language sql stable security invoker set search_path = public
as $$
  select t.id, t.project_id, p.slug, t.title, t.type, t.reply_count, t.last_post_at, h.score
  from public.hot_threads_mv h
  join public.threads t on t.id = h.thread_id
  join public.projects p on p.id = t.project_id
  order by h.score desc
  limit least(greatest(p_limit, 1), 50);
$$;
revoke execute on function public.hot_threads(int) from public;
grant execute on function public.hot_threads(int) to anon, authenticated;
