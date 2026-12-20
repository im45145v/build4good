-- 0011: AI collaborators ("lenses"). Opt-in per idea, human-in-charge.
--
-- Tables: ai_settings (kill switch + caps), ai_runs, ai_outputs, ai_proposals, ai_feedback.
-- Writes to runs/outputs/proposals come from the SERVER (service_role); humans change
-- proposals only through the definer RPCs below (accept creates a real need / milestone /
-- question thread via the existing create_need / create_thread / milestones paths).
-- SQLSTATEs: RL001 (rate limited, from check_rate_limit), AI001 paused (kill switch),
-- AI002 AI not enabled for the idea, AI003 daily budget used, AI004 a run is in progress,
-- 42501 permission, NF001 not found, 22023 invalid input.
-- Depends on 0001..0010. Re-runnable.

-- ---------------------------------------------------------------------------
-- 1. projects.ai_enabled (opt-in, default off)
-- ---------------------------------------------------------------------------
alter table public.projects add column if not exists ai_enabled boolean not null default false;
grant select (ai_enabled) on public.projects to anon, authenticated;
-- The existing "editors can update visible projects" RLS policy + projects_guard_update
-- (0010) decide who may flip it: managers yes, fact editors no (the guard rejects any
-- column outside features/tech_stack for them).
grant update (ai_enabled) on public.projects to authenticated;

-- ---------------------------------------------------------------------------
-- 2. ai_settings: single row, admin only
-- ---------------------------------------------------------------------------
create table if not exists public.ai_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,                       -- global kill switch
  daily_neuron_budget int not null default 8000 check (daily_neuron_budget >= 0),
  per_user_daily_runs int not null default 10 check (per_user_daily_runs between 0 and 1000),
  per_user_daily_incubations int not null default 3 check (per_user_daily_incubations between 0 and 100),
  per_project_daily_runs int not null default 6 check (per_project_daily_runs between 0 and 1000),
  provider text not null default 'auto' check (provider in ('auto', 'workers-ai', 'anthropic', 'mock')),
  updated_at timestamptz not null default now()
);
insert into public.ai_settings (id) values (true) on conflict do nothing;
alter table public.ai_settings enable row level security;
drop policy if exists "anyone reads ai settings" on public.ai_settings;
create policy "anyone reads ai settings" on public.ai_settings for select using (true);
drop policy if exists "admins update ai settings" on public.ai_settings;
create policy "admins update ai settings" on public.ai_settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.ai_settings from anon, authenticated;
grant select (id, enabled, daily_neuron_budget, per_user_daily_runs, per_user_daily_incubations,
              per_project_daily_runs, provider, updated_at) on public.ai_settings to anon, authenticated;
grant update (enabled, daily_neuron_budget, per_user_daily_runs, per_user_daily_incubations,
              per_project_daily_runs, provider, updated_at) on public.ai_settings to authenticated;
grant all on public.ai_settings to service_role;

-- ---------------------------------------------------------------------------
-- 3. ai_runs / ai_outputs / ai_proposals / ai_feedback
-- ---------------------------------------------------------------------------
create table if not exists public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  parent_run_id uuid references public.ai_runs(id) on delete cascade,
  triggered_by uuid references public.users(id) on delete set null,     -- null = scheduled
  kind text not null check (kind in ('lens', 'incubation', 'digest', 'synthesis')),
  lens text check (lens is null or char_length(lens) <= 40),
  prompt_version text not null default 'v1',
  provider text,
  model text,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed', 'skipped', 'cancelled')),
  input_hash text,
  tokens_in int,
  tokens_out int,
  neurons_est numeric,
  cost_usd_est numeric,
  latency_ms int,
  error_code text check (error_code is null or char_length(error_code) <= 60),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists ai_runs_project_idx on public.ai_runs (project_id, created_at desc);
create index if not exists ai_runs_user_idx on public.ai_runs (triggered_by, created_at desc);
create index if not exists ai_runs_parent_idx on public.ai_runs (parent_run_id);
create index if not exists ai_runs_day_idx on public.ai_runs (created_at desc) where neurons_est is not null;
alter table public.ai_runs enable row level security;

create table if not exists public.ai_outputs (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.ai_runs(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  lens text not null check (char_length(lens) <= 40),
  model text,
  prompt_version text not null default 'v1',
  content jsonb not null check (pg_column_size(content) < 200000),
  safety_flags jsonb not null default '[]'::jsonb,
  hidden_at timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 500),
  hidden_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ai_outputs_project_idx on public.ai_outputs (project_id, created_at desc);
create index if not exists ai_outputs_run_idx on public.ai_outputs (run_id);
alter table public.ai_outputs enable row level security;

create table if not exists public.ai_proposals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  output_id uuid references public.ai_outputs(id) on delete set null,
  lens text check (lens is null or char_length(lens) <= 40),
  kind text not null check (kind in ('need', 'milestone', 'question', 'risk')),
  title varchar(80) not null check (char_length(btrim(title)) >= 3),
  detail varchar(400) not null default '',
  priority smallint not null default 3 check (priority between 1 and 5),
  sources text[] not null default '{}',
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 120),
  state text not null default 'proposed' check (state in ('proposed', 'accepted', 'rejected')),
  decided_by uuid references public.users(id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 300),
  created_ref_type text check (created_ref_type is null or created_ref_type in ('need', 'milestone', 'thread')),
  created_ref_id uuid,
  created_at timestamptz not null default now(),
  unique (project_id, dedupe_key)
);
create index if not exists ai_proposals_project_idx on public.ai_proposals (project_id, state, created_at desc);
create index if not exists ai_proposals_output_idx on public.ai_proposals (output_id);
alter table public.ai_proposals enable row level security;

create table if not exists public.ai_feedback (
  output_id uuid not null references public.ai_outputs(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  rating smallint not null check (rating in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (output_id, user_id)
);
alter table public.ai_feedback enable row level security;

-- ---------------------------------------------------------------------------
-- 4. RLS + grants
-- ---------------------------------------------------------------------------
-- runs: managers, moderators and the person who triggered them
drop policy if exists "run owners and managers read ai runs" on public.ai_runs;
create policy "run owners and managers read ai runs" on public.ai_runs
  for select to authenticated
  using (triggered_by = (select auth.uid()) or public.can_manage_project(project_id) or (select public.is_moderator()));
revoke all on public.ai_runs from anon, authenticated;
grant select on public.ai_runs to authenticated;
grant all on public.ai_runs to service_role;

-- outputs: public when the (visible) idea has AI enabled and the output is not hidden
drop policy if exists "ai outputs are readable on opted-in ideas" on public.ai_outputs;
create policy "ai outputs are readable on opted-in ideas" on public.ai_outputs
  for select using (
    exists (select 1 from public.projects p where p.id = project_id)       -- projects RLS: not hidden
    and ((hidden_at is null and exists (select 1 from public.projects p where p.id = project_id and p.ai_enabled))
         or public.can_manage_project(project_id)
         or (select public.is_moderator())));
revoke all on public.ai_outputs from anon, authenticated;
grant select on public.ai_outputs to anon, authenticated;
grant all on public.ai_outputs to service_role;

drop policy if exists "ai proposals are readable on opted-in ideas" on public.ai_proposals;
create policy "ai proposals are readable on opted-in ideas" on public.ai_proposals
  for select using (
    exists (select 1 from public.projects p where p.id = project_id)
    and (exists (select 1 from public.projects p where p.id = project_id and p.ai_enabled)
         or public.can_manage_project(project_id)));
revoke all on public.ai_proposals from anon, authenticated;
grant select on public.ai_proposals to anon, authenticated;
grant all on public.ai_proposals to service_role;
-- state changes happen only through ai_accept_proposal / ai_reject_proposal

drop policy if exists "users read own ai feedback" on public.ai_feedback;
create policy "users read own ai feedback" on public.ai_feedback
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "users rate visible ai outputs" on public.ai_feedback;
create policy "users rate visible ai outputs" on public.ai_feedback
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.ai_outputs o where o.id = output_id));
drop policy if exists "users change own ai rating" on public.ai_feedback;
create policy "users change own ai rating" on public.ai_feedback
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke all on public.ai_feedback from anon, authenticated;
grant select on public.ai_feedback to authenticated;
grant insert (output_id, user_id, rating) on public.ai_feedback to authenticated;
grant update (rating) on public.ai_feedback to authenticated;
grant all on public.ai_feedback to service_role;

-- ---------------------------------------------------------------------------
-- 5. Quota + run creation
-- ---------------------------------------------------------------------------
-- Checks every gate and creates the run row(s). Returns {run_id, children:[{lens,id}]}.
--   p_kind 'lens'       : one run for p_lenses[1]; any signed-in member may ask (quota-limited)
--   p_kind 'incubation' : parent run + one child per lens; managers only
create or replace function public.ai_begin_run(
  p_project_id uuid, p_kind text, p_lenses text[], p_prompt_version text default 'v1'
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_set public.ai_settings%rowtype;
  v_proj public.projects%rowtype;
  v_run uuid;
  v_children jsonb := '[]'::jsonb;
  v_lens text;
  v_child uuid;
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
  select * into v_set from public.ai_settings where id;
  if not found or not v_set.enabled then
    raise exception 'ai_paused' using errcode = 'AI001';
  end if;
  select * into v_proj from public.projects where id = p_project_id;   -- RLS-equivalent check below
  if not found or (v_proj.hidden_at is not null and not public.is_admin() and v_proj.proposer_id is distinct from v_uid) then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if v_proj.status = 'archived' then
    raise exception 'project_archived' using errcode = '22023';
  end if;
  if not v_proj.ai_enabled then
    raise exception 'ai_not_enabled' using errcode = 'AI002';
  end if;
  if p_kind = 'incubation' and not public.can_manage_project(p_project_id) then
    raise exception 'only managers can incubate' using errcode = '42501';
  end if;
  if exists (select 1 from public.ai_runs
             where project_id = p_project_id and parent_run_id is null
               and status in ('queued', 'running') and created_at > now() - interval '3 minutes') then
    raise exception 'ai_busy' using errcode = 'AI004';
  end if;
  if (select coalesce(sum(neurons_est), 0) from public.ai_runs where created_at >= v_today) >= v_set.daily_neuron_budget then
    raise exception 'ai_budget_used' using errcode = 'AI003';
  end if;
  if (select count(*) from public.ai_runs
      where project_id = p_project_id and parent_run_id is null and created_at > now() - interval '1 day')
     >= v_set.per_project_daily_runs then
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
revoke execute on function public.ai_begin_run(uuid, text, text[], text) from public, anon;
grant execute on function public.ai_begin_run(uuid, text, text[], text) to authenticated;

-- Cheap read used by the UI: may this person start a run right now, and if not why?
create or replace function public.ai_run_gate(p_project_id uuid)
returns text
language plpgsql stable
security definer set search_path = public
as $$
declare
  v_set public.ai_settings%rowtype;
  v_today timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  select * into v_set from public.ai_settings where id;
  if not found or not v_set.enabled then return 'paused'; end if;
  if (select coalesce(sum(neurons_est), 0) from public.ai_runs where created_at >= v_today) >= v_set.daily_neuron_budget then
    return 'budget';
  end if;
  if (select count(*) from public.ai_runs
      where project_id = p_project_id and parent_run_id is null and created_at > now() - interval '1 day')
     >= v_set.per_project_daily_runs then
    return 'project_limit';
  end if;
  return 'ok';
end;
$$;
revoke execute on function public.ai_run_gate(uuid) from public, anon;
grant execute on function public.ai_run_gate(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Accept / reject / delete / rate
-- ---------------------------------------------------------------------------
create or replace function public.ai_lens_discipline(p_lens text)
returns text
language sql immutable
as $$
  select case p_lens
    when 'architect' then 'architecture'
    when 'legal_scout' then 'legal'
    when 'idea_sharpener' then 'research'
    when 'impact_analyst' then 'research'
    when 'feasibility' then 'software'
    when 'accessibility_inclusion' then 'accessibility'
    when 'funding_scout' then 'funding'
    when 'devils_advocate' then 'research'
    when 'team_builder' then 'project-mgmt'
    when 'summarizer' then 'project-mgmt'
    else 'domain'
  end;
$$;
revoke execute on function public.ai_lens_discipline(text) from public, anon;

-- Creates the real record for a proposal, owned by the accepting human.
-- Idempotent: accepting an already accepted proposal returns the stored reference.
create or replace function public.ai_accept_proposal(
  p_proposal_id uuid, p_title text default null, p_detail text default null
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_p public.ai_proposals%rowtype;
  v_title text;
  v_detail text;
  v_body text;
  v_ref uuid;
  v_ref_type text;
  v_footer text := E'\n\n\u2014 Proposed by an AI lens in the incubation report; accepted by a maintainer. AI-generated, not professional advice.';
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  select * into v_p from public.ai_proposals where id = p_proposal_id for update;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if not public.can_manage_project(v_p.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_p.state = 'accepted' then
    return jsonb_build_object('ref_type', v_p.created_ref_type, 'ref_id', v_p.created_ref_id, 'already', true);
  end if;
  if v_p.state <> 'proposed' then
    raise exception 'proposal_closed' using errcode = '22023';
  end if;
  v_title := left(btrim(coalesce(nullif(btrim(p_title), ''), v_p.title)), 80);
  v_detail := left(btrim(coalesce(p_detail, v_p.detail)), 400);
  if char_length(v_title) < 3 then
    raise exception 'invalid title' using errcode = '22023';
  end if;
  v_body := case when v_detail = '' then v_title else v_detail end || v_footer;

  if v_p.kind = 'need' then
    v_ref := public.create_need(v_p.project_id, v_title, v_body,
               public.ai_lens_discipline(coalesce(v_p.lens, 'domain')),
               '{}'::text[], null, null, null, 'normal', 1::smallint, '{}'::text[]);
    v_ref_type := 'need';
  elsif v_p.kind = 'milestone' then
    insert into public.milestones (project_id, title, description, position, created_by)
      values (v_p.project_id, v_title, v_body,
              least(coalesce((select max(position) + 1 from public.milestones where project_id = v_p.project_id), 0), 32000)::smallint,
              v_uid)
      returning id into v_ref;
    v_ref_type := 'milestone';
  else
    v_ref := public.create_thread(v_p.project_id,
               case when v_p.kind = 'question' then 'question' else 'discussion' end,
               case when v_p.kind = 'risk' then left('Risk: ' || v_title, 200) else v_title end,
               v_body, null, '{}'::jsonb, '{}'::text[]);
    v_ref_type := 'thread';
  end if;

  update public.ai_proposals
    set state = 'accepted', decided_by = v_uid, decided_at = now(),
        title = v_title, detail = left(v_detail, 400),
        created_ref_type = v_ref_type, created_ref_id = v_ref
    where id = p_proposal_id;
  insert into public.activity_log (project_id, actor_id, action, meta)
    values (v_p.project_id, v_uid, 'ai_proposal_accepted',
            jsonb_build_object('proposal_id', p_proposal_id, 'kind', v_p.kind, 'ref_type', v_ref_type, 'ref_id', v_ref));
  return jsonb_build_object('ref_type', v_ref_type, 'ref_id', v_ref, 'already', false);
end;
$$;
revoke execute on function public.ai_accept_proposal(uuid, text, text) from public, anon;
grant execute on function public.ai_accept_proposal(uuid, text, text) to authenticated;

create or replace function public.ai_reject_proposal(p_proposal_id uuid, p_note text default null)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_p public.ai_proposals%rowtype;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  select * into v_p from public.ai_proposals where id = p_proposal_id for update;
  if not found then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if not public.can_manage_project(v_p.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_p.state = 'accepted' then
    raise exception 'proposal_closed' using errcode = '22023';
  end if;
  update public.ai_proposals
    set state = 'rejected', decided_by = v_uid, decided_at = now(),
        decision_note = nullif(left(btrim(coalesce(p_note, '')), 300), '')
    where id = p_proposal_id;
  insert into public.activity_log (project_id, actor_id, action, meta)
    values (v_p.project_id, v_uid, 'ai_proposal_rejected',
            jsonb_build_object('proposal_id', p_proposal_id, 'kind', v_p.kind));
end;
$$;
revoke execute on function public.ai_reject_proposal(uuid, text) from public, anon;
grant execute on function public.ai_reject_proposal(uuid, text) to authenticated;

-- Managers (and admins) delete AI output for their idea; its proposals keep their state.
create or replace function public.ai_delete_output(p_output_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare v_project uuid;
begin
  select project_id into v_project from public.ai_outputs where id = p_output_id;
  if v_project is null then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  if auth.uid() is null or not public.can_manage_project(v_project) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.ai_outputs where id = p_output_id;
end;
$$;
revoke execute on function public.ai_delete_output(uuid) from public, anon;
grant execute on function public.ai_delete_output(uuid) to authenticated;

-- Rating: insert-or-update with a daily cap.
create or replace function public.ai_rate_output(p_output_id uuid, p_rating smallint)
returns void
language plpgsql
security definer set search_path = public
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_rating not in (-1, 1) then
    raise exception 'invalid rating' using errcode = '22023';
  end if;
  if not exists (select 1 from public.ai_outputs o where o.id = p_output_id and o.hidden_at is null)
     or not public.can_participate() then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  perform public.check_rate_limit('ai_feedback', 60, interval '1 day');
  insert into public.ai_feedback (output_id, user_id, rating) values (p_output_id, v_uid, p_rating)
    on conflict (output_id, user_id) do update set rating = excluded.rating;
end;
$$;
revoke execute on function public.ai_rate_output(uuid, smallint) from public, anon;
grant execute on function public.ai_rate_output(uuid, smallint) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Reporting + moderation of AI output (flags.item_type 'ai_output')
-- ---------------------------------------------------------------------------
alter table public.flags
  drop constraint if exists flags_item_type_check,
  add constraint flags_item_type_check
    check (item_type in ('project', 'comment', 'thread', 'post', 'need', 'update', 'user', 'ai_output'));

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
    when 'ai_output' then (select project_id from public.ai_outputs where id = p_id)
    else null
  end;
$$;
revoke execute on function public.item_project_id(text, uuid) from public, anon, authenticated;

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
    when 'ai_output' then exists (select 1 from public.ai_outputs where id = new.item_id)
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
revoke execute on function public.flags_before_insert() from public, anon, authenticated;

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
    if v_is_op then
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
  elsif p_type = 'ai_output' then
    update public.ai_outputs set hidden_at = v_at, hidden_reason = v_reason, hidden_by = v_by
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
  if p_item_type not in ('project', 'comment', 'thread', 'post', 'need', 'update', 'task', 'ai_output') then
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
        when 'ai_output' then (select hidden_by from public.ai_outputs where id = p_item_id)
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
