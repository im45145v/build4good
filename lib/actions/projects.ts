'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { after } from 'next/server';
import { slugify, MAX_PROJECT_TAGS } from '@/lib/tags';
import { LIMITS, REPO_UPVOTE_THRESHOLD } from '@/lib/constants';
import { postToDiscord } from '@/lib/discord';
import { getProjectWebhookInternal } from '@/lib/supabase/admin';
import {
  friendlyError,
  isHttpUrl,
  isRateLimited,
  UUID_PATTERN,
} from '@/lib/actions/errors';

export type ActionState = { ok?: boolean; error?: string; message?: string };

async function requireUser(nextPath: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return { supabase, user };
}

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/admin/tags');
  const { data: profile } = await supabase
    .from('users')
    .select('is_admin')
    .eq('id', user.id)
    .single();
  if (!profile?.is_admin) redirect('/');
  return supabase;
}

export async function createProject(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase } = await requireUser('/projects/new');

  const title = String(formData.get('title') ?? '').trim();
  const summary = String(formData.get('summary') ?? '').trim();
  const body = String(formData.get('body') ?? '').trim();
  const existingRepoUrl = String(formData.get('existing_repo_url') ?? '').trim();
  const discordRequest = String(
    formData.get('discord_channel_request') ?? ''
  ).trim();

  const requestedTags = Array.from(
    new Set(formData.getAll('tags').map(String).filter(Boolean))
  ).slice(0, MAX_PROJECT_TAGS);
  const helpNeeded = Array.from(
    new Set(
      formData
        .getAll('help_needed')
        .map((value) => String(value).trim())
        .filter(Boolean)
    )
  );

  if (!title) return { error: 'Please add a title.' };
  if (title.length < LIMITS.TITLE_MIN || title.length > LIMITS.TITLE_MAX)
    return {
      error: `Title must be ${LIMITS.TITLE_MIN}–${LIMITS.TITLE_MAX} characters.`,
    };
  if (!summary) return { error: 'Please add a summary.' };
  if (summary.length > LIMITS.SUMMARY_MAX)
    return { error: `Summary must be ${LIMITS.SUMMARY_MAX} characters or fewer.` };
  if (body.length > LIMITS.BODY_MAX)
    return { error: `Description must be ${LIMITS.BODY_MAX} characters or fewer.` };
  if (helpNeeded.length > LIMITS.HELP_NEEDED_MAX_ITEMS)
    return {
      error: `List at most ${LIMITS.HELP_NEEDED_MAX_ITEMS} kinds of help.`,
    };
  if (helpNeeded.some((item) => item.length > LIMITS.HELP_NEEDED_ITEM_MAX))
    return {
      error: `Each kind of help must be ${LIMITS.HELP_NEEDED_ITEM_MAX} characters or fewer.`,
    };
  if (existingRepoUrl) {
    if (existingRepoUrl.length > LIMITS.REPO_URL_MAX || !isHttpUrl(existingRepoUrl))
      return { error: 'Repo URL must be a valid http:// or https:// link.' };
  }
  if (discordRequest.length > LIMITS.DISCORD_REQUEST_MAX)
    return {
      error: `Discord channel request must be ${LIMITS.DISCORD_REQUEST_MAX} characters or fewer.`,
    };

  // One transaction in the database: project + tags + maintainer role + log.
  // Slug collisions are retried inside the function.
  const { data: slug, error } = await supabase.rpc('create_project', {
    p_title: title,
    p_summary: summary,
    p_body: body,
    p_slug: slugify(title) || 'project',
    p_help_needed: helpNeeded,
    p_existing_repo_url: existingRepoUrl || null,
    p_discord_channel_request: discordRequest || null,
    p_tag_slugs: requestedTags,
  });

  if (error || !slug) return { error: friendlyError(error) };

  revalidatePath('/');
  redirect(`/projects/${slug}`);
}

export async function toggleUpvote(projectId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: 'AUTH_REQUIRED' as const };
  if (!UUID_PATTERN.test(projectId)) return { error: 'Project not found.' };

  // Atomic and idempotent in the database (insert-or-delete + count + auto-promote).
  const { data, error } = await supabase.rpc('toggle_upvote', {
    p_project_id: projectId,
  });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return { error: friendlyError(error) };

  const promoted = Boolean(row.promoted);
  if (promoted) {
    // The DB trigger already moved the project to "needs-repo" and logged
    // 'auto_promoted'. Announce it on Discord using the service-role webhook
    // lookup (clients cannot read the webhook), after the response is sent.
    after(async () => {
      try {
        const { data: project } = await supabase
          .from('projects')
          .select('title')
          .eq('id', projectId)
          .maybeSingle();
        const webhook = await getProjectWebhookInternal(projectId);
        await postToDiscord(webhook, {
          content: `**${project?.title ?? 'A project'}** reached ${REPO_UPVOTE_THRESHOLD} upvotes and now needs a repo!`,
        });
      } catch (error) {
        console.error('[build4good] promotion notice failed:', (error as Error).message);
      }
    });
    revalidatePath('/projects/[slug]', 'page');
  }

  revalidatePath('/');
  return {
    upvoted: Boolean(row.upvoted),
    count: Number(row.count ?? 0),
    promoted,
  };
}

export async function addComment(formData: FormData): Promise<void> {
  const requestedSlug = String(formData.get('slug') ?? '');
  const { supabase, user } = await requireUser(`/projects/${requestedSlug}`);

  const projectId = String(formData.get('project_id') ?? '');
  const body = String(formData.get('body') ?? '').trim();
  const isSuggestion = formData.get('is_suggestion') === 'on';

  // Use the stored slug for redirects, not the client-supplied one.
  const { data: project } = UUID_PATTERN.test(projectId)
    ? await supabase.from('projects').select('slug').eq('id', projectId).maybeSingle()
    : { data: null };
  if (!project) redirect('/');
  const slug = project.slug;

  let failure: string | null = null;
  if (!body) failure = 'empty';
  else if (body.length > LIMITS.COMMENT_MAX) failure = 'too_long';
  else {
    const { error } = await supabase.from('comments').insert({
      project_id: projectId,
      user_id: user.id,
      body,
      is_suggestion: isSuggestion,
    });
    if (error) failure = isRateLimited(error) ? 'rate_limited' : 'failed';
  }

  if (failure) {
    // Surface via ?comment_error=empty|too_long|rate_limited|failed
    redirect(`/projects/${slug}?comment_error=${failure}#comments`);
  }

  revalidatePath(`/projects/${slug}`);
  revalidatePath('/');
  redirect(`/projects/${slug}#comments`);
}

export async function flagItem(input: {
  itemType: 'project' | 'comment';
  itemId: string;
  reason?: string;
}): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'AUTH_REQUIRED' };

  if (input.itemType !== 'project' && input.itemType !== 'comment')
    return { error: 'Unknown item type.' };
  if (!UUID_PATTERN.test(input.itemId)) return { error: 'Item not found.' };

  const reason = input.reason?.trim() || 'Needs moderator review';
  if (reason.length > LIMITS.FLAG_REASON_MAX)
    return {
      error: `Reason must be ${LIMITS.FLAG_REASON_MAX} characters or fewer.`,
    };

  const { error } = await supabase.from('flags').insert({
    item_type: input.itemType,
    item_id: input.itemId,
    user_id: user.id,
    reason,
  });

  if (error) {
    if (error.code === '23505')
      return { error: 'You already reported this — thanks, we have it.' };
    if (error.code === 'NF001') return { error: 'That item no longer exists.' };
    return { error: friendlyError(error) };
  }
  return { ok: true, message: 'Thanks — reported for review.' };
}

export async function requestTag(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, user } = await requireUser('/projects/new');
  const label = String(formData.get('label') ?? '').trim();

  if (!label) return { error: 'Enter a tag name.' };
  if (label.length > LIMITS.TAG_LABEL_MAX)
    return { error: `Tag names must be ${LIMITS.TAG_LABEL_MAX} characters or fewer.` };
  const slug = slugify(label);
  if (!slug) return { error: 'Enter a valid tag name.' };

  const { data: existing } = await supabase
    .from('tags')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (existing) return { error: `"${label}" is already a curated tag.` };

  // Owners can read their own requests (RLS), so this only sees the caller's.
  const escaped = label.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data: pending } = await supabase
    .from('tag_requests')
    .select('id')
    .eq('user_id', user.id)
    .eq('status', 'pending')
    .ilike('label', escaped)
    .limit(1)
    .maybeSingle();
  if (pending)
    return { message: `"${label}" is already awaiting review.` };

  const { error } = await supabase
    .from('tag_requests')
    .insert({ label, user_id: user.id });
  if (error) return { error: friendlyError(error) };

  revalidatePath('/admin/tags');
  return { ok: true, message: `Requested "${label}" — an admin will review it.` };
}

export async function approveTag(formData: FormData): Promise<void> {
  const supabase = await requireAdmin();
  const id = String(formData.get('request_id') ?? '');

  const { data: request } = await supabase
    .from('tag_requests')
    .select('id, label')
    .eq('id', id)
    .maybeSingle();

  if (request) {
    const slug = slugify(request.label);
    if (slug) {
      await supabase
        .from('tags')
        .upsert(
          { slug, label: request.label, is_curated: true },
          { onConflict: 'slug', ignoreDuplicates: true }
        );
    }
    await supabase
      .from('tag_requests')
      .update({ status: 'approved' })
      .eq('id', id);
    revalidatePath('/');
  }

  revalidatePath('/admin/tags');
  redirect('/admin/tags');
}

export async function rejectTag(formData: FormData): Promise<void> {
  const supabase = await requireAdmin();
  const id = String(formData.get('request_id') ?? '');

  await supabase
    .from('tag_requests')
    .update({ status: 'rejected' })
    .eq('id', id);

  revalidatePath('/admin/tags');
  redirect('/admin/tags');
}