'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { slugify, MAX_PROJECT_TAGS } from '@/lib/tags';

export type ActionState = { ok?: boolean; error?: string; message?: string };

type Supabase = Awaited<ReturnType<typeof createClient>>;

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

async function uniqueSlug(supabase: Supabase, title: string) {
  const root = slugify(title) || 'project';
  const { data } = await supabase
    .from('projects')
    .select('slug')
    .like('slug', `${root}%`);
  const taken = new Set((data ?? []).map((row) => row.slug));
  if (!taken.has(root)) return root;
  let n = 2;
  while (taken.has(`${root}-${n}`)) n += 1;
  return `${root}-${n}`;
}

export async function createProject(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, user } = await requireUser('/projects/new');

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
  if (!summary) return { error: 'Please add a summary.' };
  if (summary.length > 500)
    return { error: 'Summary must be 500 characters or fewer.' };
  if (existingRepoUrl && !/^https?:\/\//i.test(existingRepoUrl))
    return { error: 'Repo URL must start with http:// or https://.' };

  const { data: validTags } = await supabase
    .from('tags')
    .select('id, slug')
    .eq('is_curated', true)
    .in('slug', requestedTags);

  const slug = await uniqueSlug(supabase, title);

  const { data: project, error } = await supabase
    .from('projects')
    .insert({
      slug,
      title,
      summary,
      body,
      help_needed: helpNeeded,
      existing_repo_url: existingRepoUrl || null,
      discord_channel_request: discordRequest || null,
      proposer_id: user.id,
      status: 'idea',
    })
    .select('id, slug')
    .single();

  if (error) return { error: error.message };

  if (validTags && validTags.length > 0) {
    await supabase.from('project_tags').insert(
      validTags.map((tag) => ({ project_id: project.id, tag_id: tag.id }))
    );
  }

  await supabase.from('project_roles').insert({
    project_id: project.id,
    user_id: user.id,
    granted_by: user.id,
    role: 'maintainer',
  });

  await supabase.from('activity_log').insert({
    project_id: project.id,
    actor_id: user.id,
    action: 'project_created',
    meta: { status: 'idea' },
  });

  revalidatePath('/');
  redirect(`/projects/${project.slug}`);
}

export async function toggleUpvote(projectId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: 'AUTH_REQUIRED' as const };

  const { data: existing } = await supabase
    .from('upvotes')
    .select('project_id')
    .eq('project_id', projectId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('upvotes')
      .delete()
      .eq('project_id', projectId)
      .eq('user_id', user.id);
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase
      .from('upvotes')
      .insert({ project_id: projectId, user_id: user.id });
    if (error) return { error: error.message };
  }

  const { data: project } = await supabase
    .from('projects')
    .select('upvote_count')
    .eq('id', projectId)
    .single();

  revalidatePath('/');
  return {
    upvoted: !existing,
    count: project?.upvote_count ?? 0,
  };
}

export async function addComment(formData: FormData): Promise<void> {
  const slug = String(formData.get('slug') ?? '');
  const { supabase, user } = await requireUser(`/projects/${slug}`);

  const projectId = String(formData.get('project_id') ?? '');
  const body = String(formData.get('body') ?? '').trim();
  const isSuggestion = formData.get('is_suggestion') === 'on';

  if (projectId && body) {
    await supabase.from('comments').insert({
      project_id: projectId,
      user_id: user.id,
      body,
      is_suggestion: isSuggestion,
    });
    revalidatePath(`/projects/${slug}`);
    revalidatePath('/');
  }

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

  const reason = input.reason?.trim() || 'Needs moderator review';

  const { error } = await supabase.from('flags').insert({
    item_type: input.itemType,
    item_id: input.itemId,
    user_id: user.id,
    reason,
  });

  if (error) return { error: error.message };
  return { ok: true, message: 'Thanks — reported for review.' };
}

export async function requestTag(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, user } = await requireUser('/projects/new');
  const label = String(formData.get('label') ?? '').trim();

  if (!label) return { error: 'Enter a tag name.' };
  const slug = slugify(label);
  if (!slug) return { error: 'Enter a valid tag name.' };

  const { data: existing } = await supabase
    .from('tags')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (existing) return { error: `"${label}" is already a curated tag.` };

  const { data: pending } = await supabase
    .from('tag_requests')
    .select('id')
    .eq('user_id', user.id)
    .eq('status', 'pending')
    .ilike('label', label)
    .maybeSingle();
  if (pending)
    return { message: `"${label}" is already awaiting review.` };

  const { error } = await supabase
    .from('tag_requests')
    .insert({ label, user_id: user.id });
  if (error) return { error: error.message };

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