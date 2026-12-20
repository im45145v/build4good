'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { friendlyError, UUID_PATTERN } from '@/lib/actions/errors';
import {
  DISCIPLINES,
  POST_KINDS,
  REACTION_KINDS,
  THREAD_KINDS,
  getDiscipline,
} from '@/lib/disciplines';
import { FORUM_LIMITS } from '@/lib/forum/types';
import { isAnswerable } from '@/lib/forum/templates';

export type ForumState = {
  ok?: boolean;
  error?: string;
  message?: string;
  postId?: string;
  /** Held for moderator review by the spam heuristic (author still sees it). */
  held?: boolean;
};

const AUTH_REQUIRED = 'AUTH_REQUIRED' as const;
const SIGN_IN_MESSAGE = 'Sign in to join the discussion.';
const ADVICE_ACK_MESSAGE =
  'Please confirm the peer-input note before posting under a professional lens.';

async function getUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

type Supa = Awaited<ReturnType<typeof createClient>>;

async function lensIdFor(supabase: Supa, slug: string): Promise<number | null> {
  if (!slug || slug === 'general') return null;
  if (!DISCIPLINES.some((d) => d.slug === slug)) return null;
  const { data } = await supabase.from('disciplines').select('id').eq('slug', slug).maybeSingle();
  return (data?.id as number | undefined) ?? null;
}

async function threadContext(supabase: Supa, threadId: string) {
  const { data } = await supabase
    .from('threads')
    .select('id, project_id, type, locked, projects(slug)')
    .eq('id', threadId)
    .maybeSingle();
  if (!data) return null;
  const projects = data.projects as unknown as { slug: string } | { slug: string }[] | null;
  const slug = Array.isArray(projects) ? projects[0]?.slug : projects?.slug;
  if (!slug) return null;
  return {
    id: data.id as string,
    projectId: data.project_id as string,
    type: data.type as string,
    slug,
  };
}

function revalidateThread(slug: string, threadId?: string) {
  revalidatePath(`/projects/${slug}`);
  if (threadId) revalidatePath(`/projects/${slug}/t/${threadId}`);
}

function validateBody(body: string): string | null {
  if (!body) return 'Write something before posting.';
  if (body.length > FORUM_LIMITS.BODY_MAX)
    return `That is too long (${FORUM_LIMITS.BODY_MAX.toLocaleString('en')} characters max).`;
  return null;
}

// ---------------------------------------------------------------------------
// Threads
// ---------------------------------------------------------------------------

export async function createThread(
  _prev: ForumState,
  formData: FormData
): Promise<ForumState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: SIGN_IN_MESSAGE };

  const projectId = String(formData.get('project_id') ?? '');
  const type = String(formData.get('type') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  const body = String(formData.get('body') ?? '').trim();
  const lens = String(formData.get('lens') ?? 'general');
  const ack = formData.get('ack') === 'on';
  const wanted = Array.from(
    new Set(formData.getAll('wanted').map(String).filter((s) => DISCIPLINES.some((d) => d.slug === s)))
  );

  if (!UUID_PATTERN.test(projectId)) return { error: 'That idea could not be found.' };
  if (!(THREAD_KINDS as readonly string[]).includes(type) || type === 'update')
    return { error: 'Pick a thread type.' };
  if (title.length < FORUM_LIMITS.TITLE_MIN || title.length > FORUM_LIMITS.TITLE_MAX)
    return {
      error: `Give it a title between ${FORUM_LIMITS.TITLE_MIN} and ${FORUM_LIMITS.TITLE_MAX} characters.`,
    };
  const bodyError = validateBody(body);
  if (bodyError) return { error: bodyError };
  if (type === 'expert_wanted' && wanted.length === 0)
    return { error: 'Pick at least one kind of expert you need.' };
  if (wanted.length > 3) return { error: 'Pick up to three kinds of expert.' };
  if (getDiscipline(lens).professional && !ack) return { error: ADVICE_ACK_MESSAGE };

  const { data: project } = await supabase
    .from('projects')
    .select('slug')
    .eq('id', projectId)
    .maybeSingle();
  if (!project) return { error: 'That idea could not be found.' };

  const lensId = await lensIdFor(supabase, lens);

  // Atomic in the database: thread + opening post + wanted lenses; rate limit
  // and spam heuristics are enforced there (RL001 / SP001 / SP002).
  const { data: threadId, error } = await supabase.rpc('create_thread', {
    p_project_id: projectId,
    p_type: type,
    p_title: title,
    p_body: body,
    p_lens_discipline_id: lensId,
    p_structured: {},
    p_wanted_discipline_slugs: type === 'expert_wanted' ? wanted : [],
  });
  if (error || !threadId) return { error: friendlyError(error) };

  revalidatePath(`/projects/${project.slug}`);
  revalidatePath('/');
  redirect(`/projects/${project.slug}/t/${threadId}`);
}

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------

export async function createPost(
  _prev: ForumState,
  formData: FormData
): Promise<ForumState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: SIGN_IN_MESSAGE };

  const threadId = String(formData.get('thread_id') ?? '');
  const parentRaw = String(formData.get('parent_id') ?? '');
  const parentId = parentRaw && UUID_PATTERN.test(parentRaw) ? parentRaw : null;
  const body = String(formData.get('body') ?? '').trim();
  const kind = String(formData.get('kind') ?? 'discussion');
  const lens = String(formData.get('lens') ?? 'general');
  const ack = formData.get('ack') === 'on';

  if (!UUID_PATTERN.test(threadId)) return { error: 'That thread could not be found.' };
  if (parentRaw && !parentId) return { error: 'That reply could not be found.' };
  if (!(POST_KINDS as readonly string[]).includes(kind)) return { error: 'Pick a reply type.' };
  const bodyError = validateBody(body);
  if (bodyError) return { error: bodyError };
  if (getDiscipline(lens).professional && !ack) return { error: ADVICE_ACK_MESSAGE };

  const ctx = await threadContext(supabase, threadId);
  if (!ctx) return { error: 'That thread no longer exists.' };
  if (kind === 'answer' && (parentId || !isAnswerable(ctx.type)))
    return { error: 'Answers can only be added to questions, critique requests and expert asks.' };

  const lensId = await lensIdFor(supabase, lens);

  // The disclaimer version is stamped by a database trigger when the lens is
  // professional (posts_before_insert), so it cannot be spoofed from here.
  const { data, error } = await supabase
    .from('posts')
    .insert({
      thread_id: threadId,
      author_id: user.id,
      parent_id: parentId,
      kind,
      lens_discipline_id: lensId,
      body,
    })
    .select('id, hidden_at')
    .maybeSingle();

  if (error) return { error: friendlyError(error) };

  revalidateThread(ctx.slug, threadId);
  const held = Boolean(data?.hidden_at);
  return {
    ok: true,
    postId: (data?.id as string | undefined) ?? undefined,
    held,
    message: held
      ? 'Posted. It is held for a quick moderator check because of the links in it.'
      : 'Reply posted',
  };
}

export async function editPost(
  _prev: ForumState,
  formData: FormData
): Promise<ForumState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: SIGN_IN_MESSAGE };

  const postId = String(formData.get('post_id') ?? '');
  const body = String(formData.get('body') ?? '').trim();
  if (!UUID_PATTERN.test(postId)) return { error: 'That post could not be found.' };
  const bodyError = validateBody(body);
  if (bodyError) return { error: bodyError };

  const { data: post } = await supabase
    .from('posts')
    .select('id, thread_id')
    .eq('id', postId)
    .maybeSingle();
  if (!post) return { error: 'That post no longer exists.' };

  // Only body/structured/lens are updatable for clients; the database writes a
  // revision row and bumps edit_count in a trigger.
  const { data, error } = await supabase
    .from('posts')
    .update({ body })
    .eq('id', postId)
    .eq('author_id', user.id)
    .select('id')
    .maybeSingle();
  if (error) return { error: friendlyError(error) };
  if (!data) return { error: 'You can only edit your own posts, and only while they are visible.' };

  const ctx = await threadContext(supabase, post.thread_id as string);
  if (ctx) revalidateThread(ctx.slug, ctx.id);
  return { ok: true, postId, message: 'Edit saved' };
}

// ---------------------------------------------------------------------------
// Reactions, follows, bookmarks (return small objects; callers update optimistically)
// ---------------------------------------------------------------------------

export type ReactionResult =
  | { error: string }
  | {
      reacted: boolean;
      counts: { helpful: number; insightful: number; needs_evidence: number; thanks: number };
    };

export async function toggleReaction(postId: string, kind: string): Promise<ReactionResult> {
  const { supabase, user } = await getUser();
  if (!user) return { error: AUTH_REQUIRED };
  if (!UUID_PATTERN.test(postId)) return { error: 'That post could not be found.' };
  if (!(REACTION_KINDS as readonly string[]).includes(kind)) return { error: 'Unknown reaction.' };

  const { data, error } = await supabase.rpc('toggle_reaction', { p_post_id: postId, p_kind: kind });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) {
    if (error?.code === '22023' && /own/i.test(error.message ?? ''))
      return { error: 'You cannot react to your own post.' };
    return { error: friendlyError(error) };
  }
  return {
    reacted: Boolean(row.reacted),
    counts: {
      helpful: Number(row.helpful ?? 0),
      insightful: Number(row.insightful ?? 0),
      needs_evidence: Number(row.needs_evidence ?? 0),
      thanks: Number(row.thanks ?? 0),
    },
  };
}

export type ToggleResult = { error: string } | { on: boolean };

export async function toggleFollowThread(threadId: string): Promise<ToggleResult> {
  const { supabase, user } = await getUser();
  if (!user) return { error: AUTH_REQUIRED };
  if (!UUID_PATTERN.test(threadId)) return { error: 'That thread could not be found.' };

  const { data: existing } = await supabase
    .from('thread_follows')
    .select('thread_id')
    .eq('thread_id', threadId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (existing) {
    const { error } = await supabase
      .from('thread_follows')
      .delete()
      .eq('thread_id', threadId)
      .eq('user_id', user.id);
    return error ? { error: friendlyError(error) } : { on: false };
  }
  const { error } = await supabase
    .from('thread_follows')
    .insert({ thread_id: threadId, user_id: user.id });
  if (error && error.code !== '23505') return { error: friendlyError(error) };
  return { on: true };
}

export async function toggleFollowProject(projectId: string): Promise<ToggleResult> {
  const { supabase, user } = await getUser();
  if (!user) return { error: AUTH_REQUIRED };
  if (!UUID_PATTERN.test(projectId)) return { error: 'That idea could not be found.' };

  const { data: existing } = await supabase
    .from('project_follows')
    .select('project_id')
    .eq('project_id', projectId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (existing) {
    const { error } = await supabase
      .from('project_follows')
      .delete()
      .eq('project_id', projectId)
      .eq('user_id', user.id);
    return error ? { error: friendlyError(error) } : { on: false };
  }
  const { error } = await supabase
    .from('project_follows')
    .insert({ project_id: projectId, user_id: user.id });
  if (error && error.code !== '23505') return { error: friendlyError(error) };
  return { on: true };
}

export async function toggleBookmark(
  itemType: 'project' | 'thread' | 'post',
  itemId: string
): Promise<ToggleResult> {
  const { supabase, user } = await getUser();
  if (!user) return { error: AUTH_REQUIRED };
  if (!['project', 'thread', 'post'].includes(itemType)) return { error: 'Unknown item type.' };
  if (!UUID_PATTERN.test(itemId)) return { error: 'That item could not be found.' };

  const { data: existing } = await supabase
    .from('bookmarks')
    .select('item_id')
    .eq('user_id', user.id)
    .eq('item_type', itemType)
    .eq('item_id', itemId)
    .maybeSingle();
  if (existing) {
    const { error } = await supabase
      .from('bookmarks')
      .delete()
      .eq('user_id', user.id)
      .eq('item_type', itemType)
      .eq('item_id', itemId);
    return error ? { error: friendlyError(error) } : { on: false };
  }
  const { error } = await supabase
    .from('bookmarks')
    .insert({ user_id: user.id, item_type: itemType, item_id: itemId });
  if (error && error.code !== '23505') return { error: friendlyError(error) };
  return { on: true };
}

// ---------------------------------------------------------------------------
// Thread state: accept / resolve / pin / lock (authorisation is in the RPCs)
// ---------------------------------------------------------------------------

export async function acceptAnswer(postId: string, accept = true): Promise<ForumState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: SIGN_IN_MESSAGE };
  if (!UUID_PATTERN.test(postId)) return { error: 'That reply could not be found.' };

  const { data: post } = await supabase
    .from('posts')
    .select('thread_id')
    .eq('id', postId)
    .maybeSingle();
  if (!post) return { error: 'That reply no longer exists.' };
  const threadId = post.thread_id as string;

  const { error } = accept
    ? await supabase.rpc('accept_post', { p_post_id: postId })
    : await supabase.rpc('resolve_thread', { p_thread_id: threadId, p_resolved: false });
  if (error) {
    if (error.code === '22023') return { error: 'That reply cannot be accepted as the answer.' };
    return { error: friendlyError(error) };
  }

  const ctx = await threadContext(supabase, threadId);
  if (ctx) revalidateThread(ctx.slug, threadId);
  return { ok: true, message: accept ? 'Marked as the accepted answer' : 'Answer unmarked' };
}

export async function setThreadState(input: {
  threadId: string;
  pinned?: boolean;
  locked?: boolean;
  resolved?: boolean;
}): Promise<ForumState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: SIGN_IN_MESSAGE };
  if (!UUID_PATTERN.test(input.threadId)) return { error: 'That thread could not be found.' };

  if (input.pinned !== undefined || input.locked !== undefined) {
    const { error } = await supabase.rpc('set_thread_state', {
      p_thread_id: input.threadId,
      p_pinned: input.pinned ?? null,
      p_locked: input.locked ?? null,
    });
    if (error) {
      if (error.code === '22023') return { error: 'You can pin up to three threads. Unpin one first.' };
      return { error: friendlyError(error) };
    }
  }
  if (input.resolved !== undefined) {
    const { error } = await supabase.rpc('resolve_thread', {
      p_thread_id: input.threadId,
      p_resolved: input.resolved,
    });
    if (error) return { error: friendlyError(error) };
  }

  const ctx = await threadContext(supabase, input.threadId);
  if (ctx) revalidateThread(ctx.slug, input.threadId);
  return { ok: true, message: 'Thread updated' };
}
