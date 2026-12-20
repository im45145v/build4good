'use server';

import { buildError } from '@/lib/build/errors';
import {
  type ActionState,
  isDate,
  isUuid,
  int,
  requireUser,
  revalidateProject,
  str,
} from '@/lib/build/server';
import { isHttpUrl } from '@/lib/actions/errors';
import { MAX_MILESTONES, isTaskStatus } from '@/lib/build/tasks';
import { isUpdateKind } from '@/lib/build/updates';

const LINK_KINDS = ['repo', 'demo', 'docs', 'design', 'chat', 'funding', 'other'];
const MILESTONE_STATUSES = ['planned', 'in_progress', 'done', 'dropped'];

// ---- links ---------------------------------------------------------------------

export async function addLink(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const projectId = str(fd, 'project_id', 40);
  const kind = str(fd, 'kind', 12) || 'other';
  const label = str(fd, 'label', 80);
  const url = str(fd, 'url', 500);
  if (!isUuid(projectId)) return { error: 'Idea not found.' };
  if (!LINK_KINDS.includes(kind)) return { error: 'Pick a link type.' };
  if (!label) return { error: 'Give the link a short label.' };
  if (!isHttpUrl(url)) return { error: 'Use a full link starting with https://.' };

  const { error } = await supabase
    .from('project_links')
    .insert({ project_id: projectId, kind, label, url, added_by: user.id });
  if (error) return { error: buildError(error) };
  await revalidateProject(supabase, projectId);
  return { ok: true, message: 'Link added.' };
}

export async function deleteLink(linkId: string, projectId: string): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(linkId)) return { error: 'Link not found.' };
  const { error } = await supabase.from('project_links').delete().eq('id', linkId);
  if (error) return { error: buildError(error) };
  if (isUuid(projectId)) await revalidateProject(supabase, projectId);
  return { ok: true };
}

// ---- milestones ----------------------------------------------------------------

export async function createMilestone(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const projectId = str(fd, 'project_id', 40);
  const title = str(fd, 'title', 140);
  const description = str(fd, 'description', 2000);
  const due = str(fd, 'due_on', 10);
  if (!isUuid(projectId)) return { error: 'Idea not found.' };
  if (title.length < 3) return { error: 'Give the milestone a title of at least 3 characters.' };
  if (due && !isDate(due)) return { error: 'Use a valid date.' };

  // Product rule: keep the plan small. At most 5 milestones that are not dropped.
  const { count } = await supabase
    .from('milestones')
    .select('id', { count: 'exact', head: true })
    .eq('project_id', projectId)
    .neq('status', 'dropped');
  if ((count ?? 0) >= MAX_MILESTONES) {
    return { error: `Keep the plan small: at most ${MAX_MILESTONES} milestones. Finish or drop one first.` };
  }

  const { error } = await supabase.from('milestones').insert({
    project_id: projectId,
    title,
    description,
    due_on: due || null,
    position: count ?? 0,
    created_by: user.id,
  });
  if (error) return { error: buildError(error) };
  await revalidateProject(supabase, projectId);
  return { ok: true, message: 'Milestone added.' };
}

export async function setMilestoneStatus(
  milestoneId: string,
  status: string,
  projectId: string
): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(milestoneId) || !MILESTONE_STATUSES.includes(status)) return { error: 'Milestone not found.' };
  const { data, error } = await supabase
    .from('milestones')
    .update({ status })
    .eq('id', milestoneId)
    .select('id')
    .maybeSingle();
  if (error) return { error: buildError(error) };
  if (!data) return { error: 'You do not have permission to do that.' };
  if (isUuid(projectId)) await revalidateProject(supabase, projectId);
  return { ok: true };
}

export async function deleteMilestone(milestoneId: string, projectId: string): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(milestoneId)) return { error: 'Milestone not found.' };
  const { error } = await supabase.from('milestones').delete().eq('id', milestoneId);
  if (error) return { error: buildError(error) };
  if (isUuid(projectId)) await revalidateProject(supabase, projectId);
  return { ok: true };
}

// ---- tasks ---------------------------------------------------------------------

export async function createTask(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const projectId = str(fd, 'project_id', 40);
  const title = str(fd, 'title', 140);
  const milestone = str(fd, 'milestone_id', 40);
  const assignee = str(fd, 'assignee_id', 40);
  const due = str(fd, 'due_on', 10);
  if (!isUuid(projectId)) return { error: 'Idea not found.' };
  if (title.length < 3) return { error: 'Give the task a title of at least 3 characters.' };
  if (milestone && !isUuid(milestone)) return { error: 'Pick a milestone from the list.' };
  if (assignee && !isUuid(assignee)) return { error: 'Pick someone from the team.' };
  if (due && !isDate(due)) return { error: 'Use a valid date.' };

  const { error } = await supabase.from('tasks').insert({
    project_id: projectId,
    title,
    milestone_id: milestone || null,
    assignee_id: assignee || null,
    due_on: due || null,
    created_by: user.id,
  });
  if (error) return { error: buildError(error) };
  await revalidateProject(supabase, projectId);
  return { ok: true, message: 'Task added.' };
}

export async function moveTask(taskId: string, status: string, projectId: string): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(taskId) || !isTaskStatus(status)) return { error: 'Task not found.' };
  const { data, error } = await supabase
    .from('tasks')
    .update({ status })
    .eq('id', taskId)
    .select('id')
    .maybeSingle();
  if (error) return { error: buildError(error) };
  if (!data) return { error: 'You do not have permission to move that task.' };
  if (isUuid(projectId)) await revalidateProject(supabase, projectId);
  return { ok: true };
}

/** Assign to a team member, or pass null to unassign. */
export async function assignTask(
  taskId: string,
  assigneeId: string | null,
  projectId: string
): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(taskId) || (assigneeId !== null && !isUuid(assigneeId))) return { error: 'Task not found.' };
  const { data, error } = await supabase
    .from('tasks')
    .update({ assignee_id: assigneeId })
    .eq('id', taskId)
    .select('id')
    .maybeSingle();
  if (error) return { error: buildError(error) };
  if (!data) return { error: 'You do not have permission to change that.' };
  if (isUuid(projectId)) await revalidateProject(supabase, projectId);
  return { ok: true };
}

export async function deleteTask(taskId: string, projectId: string): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(taskId)) return { error: 'Task not found.' };
  const { error } = await supabase.from('tasks').delete().eq('id', taskId);
  if (error) return { error: buildError(error) };
  if (isUuid(projectId)) await revalidateProject(supabase, projectId);
  return { ok: true };
}

// ---- updates -------------------------------------------------------------------

export async function postUpdate(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const projectId = str(fd, 'project_id', 40);
  const kind = str(fd, 'kind', 20) || 'progress';
  const title = str(fd, 'title', 140);
  const body = str(fd, 'body', 5000);
  if (!isUuid(projectId)) return { error: 'Idea not found.' };
  if (!isUpdateKind(kind)) return { error: 'Pick an update type.' };
  if (title.length < 3) return { error: 'Give the update a title of at least 3 characters.' };
  if (!body) return { error: 'Write a few words about what changed.' };

  const { error } = await supabase
    .from('project_updates')
    .insert({ project_id: projectId, author_id: user.id, kind, title, body });
  if (error) return { error: buildError(error, 'That did not save. Your text is still here. Try again?') };
  await revalidateProject(supabase, projectId);
  return { ok: true, message: 'Update posted.' };
}

export async function deleteUpdate(updateId: string, projectId: string): Promise<ActionState> {
  const { supabase } = await requireUser();
  if (!isUuid(updateId)) return { error: 'Update not found.' };
  const { error } = await supabase.from('project_updates').delete().eq('id', updateId);
  if (error) return { error: buildError(error) };
  if (isUuid(projectId)) await revalidateProject(supabase, projectId);
  return { ok: true };
}

// ---- ledger --------------------------------------------------------------------

/** Managers credit someone for work done off-platform (design review, legal read...). */
export async function creditContributor(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const projectId = str(fd, 'project_id', 40);
  const userId = str(fd, 'user_id', 40);
  const note = str(fd, 'note', 280);
  const weight = int(fd, 'weight', 1, 5) ?? 2;
  const discipline = str(fd, 'discipline', 40) || null;
  if (!isUuid(projectId) || !isUuid(userId)) return { error: 'Pick someone from the team.' };
  if (!note) return { error: 'Add a short note saying what they did.' };

  const { error } = await supabase.rpc('add_contribution', {
    p_project_id: projectId,
    p_user_id: userId,
    p_note: note,
    p_weight: weight,
    p_discipline_slug: discipline,
  });
  if (error) return { error: buildError(error) };
  await revalidateProject(supabase, projectId);
  return { ok: true, message: 'Credit added to their profile.' };
}
