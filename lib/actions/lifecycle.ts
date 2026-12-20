'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { validateTransition } from '@/lib/lifecycle';
import { postToDiscord } from '@/lib/discord';
import {
  CONTINUE_COOLDOWN_DAYS,
  STATUS_LABELS,
  type ProjectStatus,
} from '@/lib/constants';
import type { ActionState } from '@/lib/actions/projects';
import { friendlyError, UUID_PATTERN } from '@/lib/actions/errors';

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

// NOTE: activity_log rows are written by the database now (triggers / definer
// RPCs in migration 0004). Clients cannot insert into it, so nothing here logs.

function label(status: string) {
  return STATUS_LABELS[status as ProjectStatus] ?? status;
}

export async function changeStatus(
  projectId: string,
  newStatus: string
): Promise<ActionState> {
  const { supabase } = await requireUser('/');
  if (!UUID_PATTERN.test(projectId)) return { error: 'Project not found.' };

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

  // The projects guard trigger re-validates the transition and logs
  // 'status_changed' with the acting user.
  const { error } = await supabase
    .from('projects')
    .update({ status: newStatus, updated_at: new Date().toISOString() })
    .eq('id', projectId);
  if (error) return { error: friendlyError(error) };

  const { data: webhook } = await supabase.rpc('project_webhook', {
    p_project_id: projectId,
  });
  after(() =>
    postToDiscord(webhook as string | null, {
      content: `**${project.title}** moved from ${label(
        project.status
      )} to ${label(newStatus)}.`,
    })
  );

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
  if (!UUID_PATTERN.test(projectId)) return { error: 'Project not found.' };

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

  // Exact (case-insensitive) match on email or GitHub username, done in a
  // SECURITY DEFINER rpc that only managers may call. No wildcard search.
  const { data: matches, error: lookupError } = await supabase.rpc(
    'find_user_for_grant',
    { p_identifier: identifier }
  );
  if (lookupError) return { error: friendlyError(lookupError) };

  const found = (matches ?? []) as {
    id: string;
    name: string | null;
    github_username: string | null;
  }[];
  if (found.length === 0)
    return {
      error: `No user found for "${identifier}". Enter their exact email or GitHub username.`,
    };
  if (found.length > 1)
    return {
      error: `More than one user matches "${identifier}". Use their email address instead.`,
    };
  const target = found[0];

  const { error } = await supabase.from('project_roles').upsert(
    {
      project_id: projectId,
      user_id: target.id,
      granted_by: user.id,
      role: 'fact_editor',
    },
    { onConflict: 'project_id,user_id,role', ignoreDuplicates: true }
  );
  if (error) return { error: friendlyError(error) };
  // 'role_granted' is logged by a trigger on project_roles.

  revalidatePath(`/projects/${project.slug}`);
  return {
    ok: true,
    message: `${
      target.name ?? target.github_username ?? 'That user'
    } can now edit the fact sheet.`,
  };
}

/**
 * Restart an archived project. Enforced in the continue_project RPC:
 *  - the proposer, a maintainer or an admin can restart it any time;
 *  - everyone else must wait CONTINUE_COOLDOWN_DAYS after it was archived.
 * (archived -> active is not part of ALLOWED_TRANSITIONS; this is the only path.)
 */
export async function continueProject(
  projectId: string
): Promise<ActionState> {
  const { supabase } = await requireUser('/');
  if (!UUID_PATTERN.test(projectId)) return { error: 'Project not found.' };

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
  if (error) {
    if (error.code === 'CP001') {
      const days = Math.max(1, Number.parseInt(error.details ?? '', 10) || CONTINUE_COOLDOWN_DAYS);
      return {
        error: `This project was archived recently. Anyone can continue it in ${days} more day${
          days === 1 ? '' : 's'
        }; until then only its proposer or a maintainer can.`,
      };
    }
    return { error: friendlyError(error) };
  }
  // 'continued' is logged inside the RPC.

  const { data: webhook } = await supabase.rpc('project_webhook', {
    p_project_id: projectId,
  });
  after(() =>
    postToDiscord(webhook as string | null, {
      content: `**${project.title}** was continued and is active again.`,
    })
  );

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
  const { supabase } = await requireUser('/');
  if (!UUID_PATTERN.test(projectId)) return { error: 'Project not found.' };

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

  // set_project_webhook also writes the 'webhook_updated' activity row.
  const { error } = await supabase.rpc('set_project_webhook', {
    p_project_id: projectId,
    p_url: url,
  });
  if (error) return { error: friendlyError(error) };

  revalidatePath(`/projects/${project.slug}`);
  return { ok: true, message: url ? 'Webhook saved.' : 'Webhook cleared.' };
}
