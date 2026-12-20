'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { friendlyError, UUID_PATTERN } from '@/lib/actions/errors';
import type { ActionState } from '@/lib/actions/projects';
import { aiDisabledByEnv, readConfig } from '@/lib/ai/provider';
import { DEFAULT_INCUBATION_LENSES, PROMPT_VERSION } from '@/lib/ai/prompts';
import { resolveProviders, runIncubationJob, runLensJob } from '@/lib/ai/orchestrator';
import { createSupabaseStore, loadProviderPreference } from '@/lib/ai/store';
import { LENS_IDS, isLensId, type LensId } from '@/lib/ai/schemas';
import { loadRunView, type RunView } from '@/lib/ai/status';

type DbError = { code?: string; message?: string; details?: string | null } | null | undefined;

async function aiFriendlyError(error: DbError): Promise<string> {
  switch (error?.code) {
    case 'AI001': return 'AI collaborators are paused right now.';
    case 'AI002': return 'Turn on AI collaborators for this idea first.';
    case 'AI003': return 'AI is resting for today (daily budget used). It comes back after 00:00 UTC.';
    case 'AI004': return 'An AI run is already in progress for this idea. Give it a minute.';
    default: return friendlyError(error);
  }
}

const SIGN_IN = 'Please sign in to use AI collaborators.';

async function requireUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

function revalidateProject() {
  revalidatePath('/projects/[slug]', 'page');
}

export async function setAiEnabled(projectId: string, enabled: boolean): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return { error: SIGN_IN };
  if (!UUID_PATTERN.test(projectId)) return { error: 'Idea not found.' };
  // RLS + projects_guard_update: only managers can change this column.
  const { data, error } = await supabase
    .from('projects').update({ ai_enabled: Boolean(enabled) }).eq('id', projectId).select('id').maybeSingle();
  if (error) return { error: await aiFriendlyError(error) };
  if (!data) return { error: 'Only the idea\u2019s maintainers can change this.' };
  revalidateProject();
  return { ok: true, message: enabled ? 'AI collaborators are on for this idea.' : 'AI collaborators are off. Their output is hidden from the public.' };
}

type StartResult = ActionState & { runId?: string };

async function begin(
  projectId: string, kind: 'lens' | 'incubation', lenses: LensId[]
): Promise<{ error: string } | { runId: string; children: { lens: string; id: string }[]; store: ReturnType<typeof createSupabaseStore>; pref: string }> {
  const { supabase, user } = await requireUser();
  if (!user) return { error: SIGN_IN };
  if (!UUID_PATTERN.test(projectId)) return { error: 'Idea not found.' };
  const cfg = readConfig();
  if (aiDisabledByEnv(cfg.env)) return { error: 'AI collaborators are paused right now.' };

  let db;
  try {
    db = createAdminClient();
  } catch {
    return { error: 'AI collaborators are not configured on this deployment.' };
  }
  const pref = await loadProviderPreference(db).catch(() => 'auto');
  if (!resolveProviders(cfg, pref)) return { error: 'AI collaborators are not configured on this deployment.' };

  const { data, error } = await supabase.rpc('ai_begin_run', {
    p_project_id: projectId, p_kind: kind, p_lenses: lenses, p_prompt_version: PROMPT_VERSION,
  });
  if (error || !data) return { error: await aiFriendlyError(error) };
  const res = data as { run_id: string; children: { lens: string; id: string }[] };
  return { runId: res.run_id, children: res.children ?? [], store: createSupabaseStore(db), pref };
}

export async function runLens(projectId: string, lens: string): Promise<StartResult> {
  if (!isLensId(lens)) return { error: 'Unknown AI lens.' };
  const b = await begin(projectId, 'lens', [lens]);
  if ('error' in b) return { error: b.error };
  after(async () => {
    await runLensJob({ store: b.store, dbProvider: b.pref }, { runId: b.runId, projectId, lens });
  });
  revalidateProject();
  return { ok: true, runId: b.runId, message: 'Started. Results appear in a few seconds.' };
}

export async function startIncubation(projectId: string, lenses?: string[]): Promise<StartResult> {
  const picked = Array.from(new Set((lenses?.length ? lenses : DEFAULT_INCUBATION_LENSES).filter(isLensId)));
  if (picked.length === 0 || picked.length > LENS_IDS.length) return { error: 'Pick at least one lens.' };
  const b = await begin(projectId, 'incubation', picked);
  if ('error' in b) return { error: b.error };
  after(async () => {
    await runIncubationJob({ store: b.store, dbProvider: b.pref }, { runId: b.runId, projectId, children: b.children });
  });
  revalidateProject();
  return { ok: true, runId: b.runId, message: 'Incubation started. Lenses report in as they finish.' };
}

export async function getRun(runId: string): Promise<RunView | null> {
  if (!UUID_PATTERN.test(runId)) return null;
  const { supabase, user } = await requireUser();
  if (!user) return null;
  return loadRunView(supabase, runId);
}

export async function acceptProposal(
  proposalId: string, edits?: { title?: string; detail?: string }
): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return { error: SIGN_IN };
  if (!UUID_PATTERN.test(proposalId)) return { error: 'Proposal not found.' };
  const title = edits?.title?.trim();
  const detail = edits?.detail?.trim();
  if (title !== undefined && (title.length < 3 || title.length > 80)) return { error: 'Title must be 3\u201380 characters.' };
  if (detail !== undefined && detail.length > 400) return { error: 'Details must be 400 characters or fewer.' };
  const { data, error } = await supabase.rpc('ai_accept_proposal', {
    p_proposal_id: proposalId, p_title: title ?? null, p_detail: detail ?? null,
  });
  if (error) return { error: await aiFriendlyError(error) };
  const r = (data ?? {}) as { ref_type?: string; already?: boolean };
  revalidateProject();
  const where = r.ref_type === 'need' ? 'Needs' : r.ref_type === 'milestone' ? 'the build plan' : 'the forum';
  return { ok: true, message: r.already ? 'Already accepted.' : `Accepted and added to ${where}.` };
}

export async function rejectProposal(proposalId: string, note?: string): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return { error: SIGN_IN };
  if (!UUID_PATTERN.test(proposalId)) return { error: 'Proposal not found.' };
  const { error } = await supabase.rpc('ai_reject_proposal', { p_proposal_id: proposalId, p_note: note?.slice(0, 300) ?? null });
  if (error) return { error: await aiFriendlyError(error) };
  revalidateProject();
  return { ok: true, message: 'Rejected.' };
}

export async function submitFeedback(outputId: string, rating: 1 | -1): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return { error: SIGN_IN };
  if (!UUID_PATTERN.test(outputId) || (rating !== 1 && rating !== -1)) return { error: 'Invalid feedback.' };
  const { error } = await supabase.rpc('ai_rate_output', { p_output_id: outputId, p_rating: rating });
  if (error) return { error: await aiFriendlyError(error) };
  return { ok: true, message: 'Thanks for the feedback.' };
}

export async function deleteAiOutput(outputId: string): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return { error: SIGN_IN };
  if (!UUID_PATTERN.test(outputId)) return { error: 'Output not found.' };
  const { error } = await supabase.rpc('ai_delete_output', { p_output_id: outputId });
  if (error) return { error: await aiFriendlyError(error) };
  revalidateProject();
  return { ok: true, message: 'Deleted.' };
}

export async function reportAiOutput(outputId: string, reason?: string): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return { error: SIGN_IN };
  if (!UUID_PATTERN.test(outputId)) return { error: 'Output not found.' };
  const { error } = await supabase.from('flags').insert({
    item_type: 'ai_output', item_id: outputId, user_id: user.id,
    reason: reason?.trim().slice(0, 500) || 'AI output needs moderator review', category: 'unsafe_advice',
  });
  if (error) {
    if (error.code === '23505') return { error: 'You already reported this \u2014 thanks, we have it.' };
    if (error.code === 'NF001') return { error: 'That output no longer exists.' };
    return { error: await aiFriendlyError(error) };
  }
  return { ok: true, message: 'Thanks \u2014 reported for review.' };
}
