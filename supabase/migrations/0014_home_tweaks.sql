-- 0014: public aggregates for the home page ("Impact Pulse", "Lenses that have joined").
-- Only counts of already-public things (visible ideas, open public needs, discoverable people)
-- are returned, so a SECURITY DEFINER function is safe and keeps the page to one cheap round trip.
-- Idempotent: safe to re-run.

create or replace function public.home_stats()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'ideas',    (select count(*) from public.projects p where p.hidden_at is null),
    'shipped',  (select count(*) from public.projects p where p.hidden_at is null and p.status = 'shipped'),
    'building', (select count(*) from public.projects p where p.hidden_at is null and p.status in ('active', 'sponsored', 'shipped')),
    'threads',  (select count(*) from public.threads t join public.projects p on p.id = t.project_id
                 where t.hidden_at is null and t.deleted_at is null and p.hidden_at is null and not t.is_legacy),
    'needs_open', (select count(*) from public.project_needs n join public.projects p on p.id = n.project_id
                   where n.status = 'open' and n.hidden_at is null and p.hidden_at is null),
    'members',  (select count(*) from public.users u where u.is_discoverable),
    'lenses_active', (select count(distinct s.discipline_id)
                      from public.member_skills ms
                      join public.skills s on s.id = ms.skill_id
                      join public.users u on u.id = ms.user_id and u.is_discoverable)
  );
$$;
revoke execute on function public.home_stats() from public;
grant execute on function public.home_stats() to anon, authenticated, service_role;

-- One row per discipline with the number of discoverable people who have at least one skill in it.
create or replace function public.lens_counts()
returns table(slug text, name text, members int)
language sql stable security definer set search_path = public
as $$
  select d.slug, d.label, coalesce(c.n, 0)::int
  from public.disciplines d
  left join (
    select s.discipline_id, count(distinct ms.user_id) as n
    from public.member_skills ms
    join public.skills s on s.id = ms.skill_id
    join public.users u on u.id = ms.user_id and u.is_discoverable
    group by s.discipline_id
  ) c on c.discipline_id = d.id
  order by d.sort_order, d.label;
$$;
revoke execute on function public.lens_counts() from public;
grant execute on function public.lens_counts() to anon, authenticated, service_role;
