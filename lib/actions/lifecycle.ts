'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { validateTransition } from '@/lib/lifecycle';
import { postToDiscord } from '@/lib/discord';
import { STATUS_LABELS, type ProjectStatus } from '@/lib/constants';
import type { ActionState } from '@/lib/actions/projects';

type Supabase = Awaited<ReturnType<typeof createClient>>;

const WEBHOOK_PATTERN =
  /^https:\/\/(canary\.|ptb\.)?discord(app)?\.com\/api\/webhooks\//i;

async function requireUser(nextPath: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return { supabase, user };
}

async function logActivity(
  supabase: Supabase,
  projectId: string,
  actorId: string,
  action: string,
  meta: Record<string, unknown>
) {
  await supabase.from('activity_log').insert({
    project_id: projectId,
    actor_id: actorId,
    action,
    meta,
  });
}

function label(status: string) {
  return STATUS_LABELS[status as ProjectStatus] ?? status;
}

export async function changeStatus(
  projectId: string,
  newStatus: string
): Promise<ActionState> {
  const { supabase, user } = await requireUser('/');

  const { data: project } = await supabase
    .from('projects')
    .select('id, slug, title, status')
    .eq('id', projectId)
    .maybeSingle();
  if (!project) return { error: 'Project not found.' };

  const { data: canManage } = await supabase.rpc('can_manage_project', {
    p_project_id: projectId,
  });
  if (!canManage)
    return { error: 'Only the proposer or a maintainer can change the status.' };

  if (!validateTransition(project.status, newStatus)) {
    return {
      error: `Cannot move from "${label(project.status)}" to "${label(
        newStatus
      )}".`,
    };
  }

  const { error } = await supabase
    .from('projects')
    .update({ status: newStatus, updated_at: new Date().toISOString() })
    .eq('id', projectId);
  if (error) return { error: error.message };

  await logActivity(supabase, projectId, user.id, 'status_changed', {
    old_status: project.status,
    new_status: newStatus,
  });

  const { data: webhook } = await supabase.rpc('project_webhook', {
    p_project_id: projectId,
  });
  await postToDiscord(webhook as string | null, {
    content: `**${project.title}** moved from ${label(
      project.status
    )} to ${label(newStatus)}.`,
  });

  revalidatePath(`/projects/${project.slug}`);
  revalidatePath('/');
  return { ok: true, message: `Status set to ${label(newStatus)}.` };
}

export async function grantFactEditor(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const projectId = String(formData.get('project_id') ?? '');
  const identifier = String(formData.get('identifier') ?? '').trim();
  const { supabase, user } = await requireUser('/');

  if (!projectId || !identifier)
    return { error: 'Enter an email or GitHub username.' };

  const { data: project } = await supabase
    .from('projects')
    .select('id, slug')
    .eq('id', projectId)
    .maybeSingle();
  if (!project) return { error: 'Project not found.' };

  const { data: canManage } = await supabase.rpc('can_manage_project', {
    p_project_id: projectId,
  });
  if (!canManage)
    return { error: 'Only the proposer or a maintainer can grant editor access.' };

  const safe = identifier.replace(/[,()"*]/g, '');
  const { data: target } = await supabase
    .from('users')
    .select('id, name, email, github_username')
    .or(`email.ilike.*${safe}*,github_username.ilike.*${safe}*`)
    .maybeSingle();
  if (!target) return { error: `No user found for "${identifier}".` };

  const { error } = await supabase.from('project_roles').upsert(
    {
      project_id: projectId,
      user_id: target.id,
      granted_by: user.id,
      role: 'fact_editor',
    },
    { onConflict: 'project_id,user_id,role', ignoreDuplicates: true }
  );
  if (error) return { error: error.message };

  await logActivity(supabase, projectId, user.id, 'role_granted', {
    role: 'fact_editor',
    user_id: target.id,
  });

  revalidatePath(`/projects/${project.slug}`);
  return {
    ok: true,
    message: `${
      target.name ?? target.email ?? 'That user'
    } can now edit the fact sheet.`,
  };
}

export async function continueProject(
  projectId: string
): Promise<ActionState> {
  const { supabase, user } = await requireUser('/');

  const { data: project } = await supabase
    .from('projects')
    .select('id, slug, title, status')
    .eq('id', projectId)
    .maybeSingle();
  if (!project) return { error: 'Project not found.' };
  if (project.status !== 'archived')
    return { error: 'Only archived projects can be continued.' };

  const { error } = await supabase.rpc('continue_project', {
    p_project_id: projectId,
  });
  if (error) return { error: error.message };

  await logActivity(supabase, projectId, user.id, 'continued', {
    old_status: 'archived',
    new_status: 'active',
  });

  const { data: webhook } = await supabase.rpc('project_webhook', {
    p_project_id: projectId,
  });
  await postToDiscord(webhook as string | null, {
    content: `**${project.title}** was continued and is active again.`,
  });

  revalidatePath(`/projects/${project.slug}`);
  revalidatePath('/');
  return { ok: true, message: 'You are now a maintainer of this project.' };
}

export async function setDiscordWebhook(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const projectId = String(formData.get('project_id') ?? '');
  const url = String(formData.get('url') ?? '').trim();
  const { supabase, user } = await requireUser('/');

  const { data: project } = await supabase
    .from('projects')
    .select('id, slug')
    .eq('id', projectId)
    .maybeSingle();
  if (!project) return { error: 'Project not found.' };

  const { data: canManage } = await supabase.rpc('can_manage_project', {
    p_project_id: projectId,
  });
  if (!canManage)
    return { error: 'Only the proposer or a maintainer can configure the webhook.' };

  if (url && !WEBHOOK_PATTERN.test(url)) {
    return {
      error: 'Enter a valid Discord webhook URL (https://discord.com/api/webhooks/…).',
    };
  }

  const { error } = await supabase.rpc('set_project_webhook', {
    p_project_id: projectId,
    p_url: url,
  });
  if (error) return { error: error.message };

  await logActivity(supabase, projectId, user.id, 'webhook_updated', {
    field: 'discord_webhook_url',
    set: Boolean(url),
  });

  revalidatePath(`/projects/${project.slug}`);
  return { ok: true, message: url ? 'Webhook saved.' : 'Webhook cleared.' };
}