'use server';

import { buildError } from '@/lib/build/errors';
import {
  type ActionState,
  int,
  isUuid,
  requireUser,
  revalidateProject,
  str,
  strs,
} from '@/lib/build/server';
import {
  HOURS_OPTIONS,
  NOTE_MAX,
  SIZE_META,
  encodeOfferMessage,
  isNeedSize,
  isWindowKey,
} from '@/lib/build/needs';

const URGENCIES = ['low', 'normal', 'high'];

function readNeed(fd: FormData) {
  const title = str(fd, 'title', 120);
  const description = str(fd, 'description', 4000);
  const discipline = str(fd, 'discipline', 40);
  const size = str(fd, 'size', 4);
  const urgency = str(fd, 'urgency', 10) || 'normal';
  const hoursWeek = int(fd, 'hours_week', 1, 80);
  const slots = int(fd, 'slots', 1, 20) ?? 1;
  const threadId = str(fd, 'thread_id', 40);
  const skills = strs(fd, 'skills', 8);
  const required = strs(fd, 'required_skills', 8).filter((s) => skills.includes(s));
  let error: string | null = null;
  if (title.length < 3) error = 'Give the need a title of at least 3 characters.';
  else if (!discipline) error = 'Pick the lens this need is for.';
  else if (!isNeedSize(size)) error = 'Pick a size.';
  else if (!URGENCIES.includes(urgency)) error = 'Pick how urgent it is.';
  else if (threadId && !isUuid(threadId)) error = 'That thread link is not valid.';
  return {
    error,
    title,
    description,
    discipline,
    size: isNeedSize(size) ? size : 'M',
    urgency,
    hoursWeek,
    slots,
    threadId: threadId || null,
    skills,
    required,
  };
}

export async function createNeed(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const projectId = str(fd, 'project_id', 40);
  if (!isUuid(projectId)) return { error: 'Idea not found.' };
  const n = readNeed(fd);
  if (n.error) return { error: n.error };

  const { data: id, error } = await supabase.rpc('create_need', {
    p_project_id: projectId,
    p_title: n.title,
    p_description: n.description,
    p_discipline_slug: n.discipline,
    p_skill_slugs: n.skills,
    p_est_hours_week: n.hoursWeek,
    p_est_hours_total: SIZE_META[n.size].hours,
    p_duration_weeks: null,
    p_urgency: n.urgency,
    p_slots: n.slots,
    p_required_skill_slugs: n.required,
  });
  if (error) return { error: buildError(error) };

  if (n.threadId && id) {
    // create_need has no thread parameter; link it afterwards (RLS: managers only).
    const { error: linkErr } = await supabase
      .from('project_needs')
      .update({ thread_id: n.threadId })
      .eq('id', id as string);
    if (linkErr) {
      await revalidateProject(supabase, projectId);
      return { ok: true, message: 'Need added, but the thread link was not saved.' };
    }
  }
  await revalidateProject(supabase, projectId);
  return { ok: true, message: 'Need added.' };
}

export async function updateNeed(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const needId = str(fd, 'need_id', 40);
  if (!isUuid(needId)) return { error: 'Need not found.' };
  const n = readNeed(fd);
  if (n.error) return { error: n.error };

  const { data: need } = await supabase
    .from('project_needs')
    .select('id, project_id')
    .eq('id', needId)
    .maybeSingle();
  if (!need) return { error: 'That need no longer exists.' };

  const { data: disc } = await supabase
    .from('disciplines')
    .select('id')
    .eq('slug', n.discipline)
    .maybeSingle();
  if (!disc) return { error: 'Pick a lens from the list.' };

  const { error } = await supabase
    .from('project_needs')
    .update({
      title: n.title,
      description: n.description,
      discipline_id: disc.id,
      est_hours_total: SIZE_META[n.size].hours,
      est_hours_week: n.hoursWeek,
      urgency: n.urgency,
      slots: n.slots,
      thread_id: n.threadId,
    })
    .eq('id', needId);
  if (error) return { error: buildError(error) };

  // Sync skills: remove the ones dropped, add the new ones, then re-flag required.
  const { data: skillRows } = await supabase.from('skills').select('id, slug').in('slug', n.skills);
  const wanted = new Map((skillRows ?? []).map((s) => [s.id as number, s.slug as string]));
  const { data: current } = await supabase.from('need_skills').select('skill_id').eq('need_id', needId);
  const have = new Set((current ?? []).map((r) => r.skill_id as number));
  const drop = [...have].filter((id) => !wanted.has(id));
  if (drop.length) {
    const { error: e } = await supabase.from('need_skills').delete().eq('need_id', needId).in('skill_id', drop);
    if (e) return { error: buildError(e) };
  }
  // required flag is not updatable by clients: re-insert rows whose flag changed
  const { data: flags } = await supabase.from('need_skills').select('skill_id, is_required').eq('need_id', needId);
  const flagById = new Map((flags ?? []).map((r) => [r.skill_id as number, r.is_required as boolean]));
  const reinsert: number[] = [];
  for (const [id, slug] of wanted) {
    const want = n.required.includes(slug);
    if (flagById.has(id) && flagById.get(id) !== want) reinsert.push(id);
  }
  if (reinsert.length) {
    await supabase.from('need_skills').delete().eq('need_id', needId).in('skill_id', reinsert);
  }
  const toAdd = [...wanted].filter(([id]) => !flagById.has(id) || reinsert.includes(id));
  if (toAdd.length) {
    const { error: e } = await supabase.from('need_skills').insert(
      toAdd.map(([id, slug]) => ({ need_id: needId, skill_id: id, is_required: n.required.includes(slug) }))
    );
    if (e) return { error: buildError(e) };
  }

  await revalidateProject(supabase, need.project_id as string);
  return { ok: true, message: 'Need updated.' };
}

export async function setNeedStatus(needId: string, status: 'open' | 'closed'): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(needId) || (status !== 'open' && status !== 'closed')) return { error: 'Need not found.' };
  const { data, error } = await supabase
    .from('project_needs')
    .update({ status })
    .eq('id', needId)
    .select('project_id')
    .maybeSingle();
  if (error) return { error: buildError(error) };
  if (!data) return { error: 'You do not have permission to do that.' };
  await revalidateProject(supabase, data.project_id as string);
  return { ok: true, message: status === 'closed' ? 'Need closed.' : 'Need reopened.' };
}

/** "I can help": creates an offer against one need. */
export async function offerHelp(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const needId = str(fd, 'need_id', 40);
  if (!isUuid(needId)) return { error: 'Need not found.' };
  const note = str(fd, 'note', NOTE_MAX + 50);
  if (note.length > NOTE_MAX) return { error: `Keep the note under ${NOTE_MAX} characters.` };
  const hours = int(fd, 'hours', 1, 80);
  if (hours !== null && !(HOURS_OPTIONS as readonly number[]).includes(hours)) {
    return { error: 'Pick one of the hours options.' };
  }
  const windowRaw = str(fd, 'window', 4);
  const message = encodeOfferMessage({
    note,
    gentle: fd.get('gentle') === 'on',
    window: isWindowKey(windowRaw) ? windowRaw : null,
  });

  const { data: need } = await supabase
    .from('project_needs')
    .select('id, project_id')
    .eq('id', needId)
    .maybeSingle();
  if (!need) return { error: 'That need no longer exists.' };

  const { error } = await supabase.from('offers').insert({
    need_id: needId,
    user_id: user.id,
    message,
    hours_per_week: hours,
  });
  if (error) {
    if (error.code === '23505') return { error: 'You already offered to help with this one.' };
    return { error: buildError(error) };
  }
  await revalidateProject(supabase, need.project_id as string);
  return { ok: true, message: 'Thanks. The team has been told. You can withdraw any time, no questions.' };
}

export async function withdrawOffer(offerId: string, projectId: string): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(offerId)) return { error: 'Offer not found.' };
  const { error } = await supabase.rpc('withdraw_offer', { p_offer_id: offerId });
  if (error) return { error: buildError(error) };
  if (isUuid(projectId)) await revalidateProject(supabase, projectId);
  return { ok: true, message: 'Withdrawn. Thank you for offering.' };
}

export async function respondToOffer(
  offerId: string,
  accept: boolean,
  projectId: string,
  note?: string
): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(offerId)) return { error: 'Offer not found.' };
  const { error } = await supabase.rpc('respond_to_offer', {
    p_offer_id: offerId,
    p_accept: accept,
    p_note: note?.trim().slice(0, 1000) || null,
    p_role_label: null,
  });
  if (error) return { error: buildError(error) };
  if (isUuid(projectId)) await revalidateProject(supabase, projectId);
  return { ok: true, message: accept ? 'Welcome aboard. They are on the team.' : 'Declined, kindly.' };
}

/** Members step back; managers remove someone else (same RPC, server-checked). */
export async function leaveTeam(projectId: string, userId?: string): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!isUuid(projectId)) return { error: 'Idea not found.' };
  const target = userId ?? user.id;
  if (!isUuid(target)) return { error: 'Member not found.' };
  const { error } = await supabase.rpc('remove_team_member', {
    p_project_id: projectId,
    p_user_id: target,
  });
  if (error) return { error: buildError(error) };
  await revalidateProject(supabase, projectId);
  return {
    ok: true,
    message: target === user.id ? 'You stepped back. Thank you for what you gave.' : 'Removed from the team.',
  };
}

export async function inviteToNeed(needId: string, userId: string, projectId: string): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(needId) || !isUuid(userId)) return { error: 'Not found.' };
  const { error } = await supabase.rpc('invite_to_need', { p_need_id: needId, p_user_id: userId });
  if (error) return { error: buildError(error) };
  if (isUuid(projectId)) await revalidateProject(supabase, projectId);
  return { ok: true, message: 'Invitation sent.' };
}

export type MatchedPerson = {
  id: string;
  name: string | null;
  handle: string | null;
  github_username: string | null;
  avatar_url: string | null;
  score: number;
  matchedSkills: string[];
  discipline: boolean;
  availability: string;
  hoursPerWeek: number | null;
};

/** Managers only (enforced by the RPC): who fits this need. Rate limited in the database. */
export async function findPeopleForNeed(
  needId: string
): Promise<{ error?: string; people?: MatchedPerson[] }> {
  const { supabase } = await requireUser();
  if (!isUuid(needId)) return { error: 'Need not found.' };
  const { data, error } = await supabase.rpc('match_people_for_need', { p_need_id: needId, p_limit: 8 });
  if (error) return { error: buildError(error) };
  const rows = (data ?? []) as {
    user_id: string;
    score: number;
    matched_skills: string[];
    discipline_overlap: boolean;
    availability: string;
    availability_hours_week: number | null;
  }[];
  if (rows.length === 0) return { people: [] };
  const { data: users } = await supabase
    .from('users')
    .select('id, name, handle, github_username, avatar_url')
    .in('id', rows.map((r) => r.user_id));
  const byId = new Map((users ?? []).map((u) => [u.id as string, u]));
  return {
    people: rows.map((r) => {
      const u = byId.get(r.user_id);
      return {
        id: r.user_id,
        name: (u?.name as string | null) ?? null,
        handle: (u?.handle as string | null) ?? null,
        github_username: (u?.github_username as string | null) ?? null,
        avatar_url: (u?.avatar_url as string | null) ?? null,
        score: Number(r.score),
        matchedSkills: r.matched_skills ?? [],
        discipline: r.discipline_overlap,
        availability: r.availability,
        hoursPerWeek: r.availability_hours_week,
      };
    }),
  };
}
