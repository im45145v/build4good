-- 0012: build-together tweaks. Adds one RPC: managers can invite a matched
-- person to a need. There was no client path to notifications (public.notify
-- is internal-only), so this definer RPC writes the 'need_match' notification
-- with data.invited = true. No new tables. Re-runnable.

create or replace function public.invite_to_need(p_need_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare n public.project_needs%rowtype;
begin
  select * into n from public.project_needs where id = p_need_id;
  if not found or auth.uid() is null or not public.can_manage_project(n.project_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if n.status <> 'open' or n.hidden_at is not null then
    raise exception 'need_not_open' using errcode = 'NF001';
  end if;
  if p_user_id = auth.uid() or public.is_team_member(n.project_id, p_user_id) then
    raise exception 'already_on_team' using errcode = '22023';
  end if;
  if not exists (select 1 from public.users u where u.id = p_user_id and u.is_discoverable) then
    raise exception 'item_not_found' using errcode = 'NF001';
  end if;
  perform public.check_rate_limit_scaled('need_invite', 5, interval '1 day');
  perform public.notify(
    p_user_id, 'need_match', auth.uid(), n.project_id, n.thread_id, null, n.id,
    jsonb_build_object('invited', true, 'title', left(n.title, 120)),
    'invite:' || n.id::text);
end;
$$;
revoke execute on function public.invite_to_need(uuid, uuid) from public, anon;
grant execute on function public.invite_to_need(uuid, uuid) to authenticated;
