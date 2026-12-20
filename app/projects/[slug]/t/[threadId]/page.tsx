import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, ChevronLeft, Lock, Pin } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import LensBadge from '@/components/forum/lens-badge';
import PostCard, { type PostContext, type PostView } from '@/components/forum/post-card';
import ReplyComposer from '@/components/forum/reply-composer';
import ThreadControls from '@/components/forum/thread-controls';
import ToggleButton from '@/components/forum/toggle-buttons';
import FlagButton from '@/components/flag-button';
import { relativeTime } from '@/components/project/time';
import {
  ALL_LENS_SLUGS,
  FALLBACK_DISCLAIMER,
  getAdviceDisclaimer,
  getDisciplineMaps,
  getPrimaryLensSlug,
  PERSON_SELECT,
} from '@/lib/forum/data';
import { pickDefaultLens } from '@/lib/forum/lens';
import { THREAD_TYPE_LABELS, isAnswerable, previewText } from '@/lib/forum/templates';
import { personName, type PostRow, type ThreadRow } from '@/lib/forum/types';
import { UUID_PATTERN } from '@/lib/actions/errors';
import type { ReactionKind } from '@/lib/disciplines';
import { siteUrl } from '@/lib/site';

type Params = Promise<{ slug: string; threadId: string }>;

const THREAD_COLUMNS =
  'id, project_id, author_id, type, title, pinned, locked, resolved_at, accepted_post_id, is_legacy, reply_count, last_post_at, created_at, hidden_at';
const POST_COLUMNS =
  'id, thread_id, author_id, parent_id, is_op, kind, lens_discipline_id, body, disclaimer_version, edited_at, edit_count, helpful_count, insightful_count, needs_evidence_count, thanks_count, hidden_at, deleted_at, created_at';

async function loadThread(slug: string, threadId: string) {
  if (!UUID_PATTERN.test(threadId)) return null;
  const supabase = await createClient();
  const { data: project } = await supabase
    .from('projects')
    .select('id, slug, title, summary')
    .eq('slug', slug)
    .maybeSingle();
  if (!project) return null;
  const { data: thread } = await supabase
    .from('threads')
    .select(`${THREAD_COLUMNS}, author:users!threads_author_id_fkey(${PERSON_SELECT})`)
    .eq('id', threadId)
    .eq('project_id', project.id)
    .maybeSingle();
  if (!thread) return null;
  return { supabase, project, thread: thread as unknown as ThreadRow };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, threadId } = await params;
  const loaded = await loadThread(slug, threadId);
  if (!loaded) return { title: 'Thread not found — build4good' };
  const { supabase, project, thread } = loaded;
  const { data: op } = await supabase
    .from('posts')
    .select('body')
    .eq('thread_id', thread.id)
    .eq('is_op', true)
    .maybeSingle();
  const title = thread.is_legacy ? `General discussion — ${project.title}` : thread.title;
  const description = previewText(op?.body ?? project.summary, 200);
  const image = `/projects/${slug}/opengraph-image`;
  return {
    title: `${title} — build4good`,
    description,
    // Held / hidden threads are visible only to their author; keep them out of search.
    robots: thread.hidden_at ? { index: false } : undefined,
    openGraph: { title, description, type: 'article', images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

export default async function ThreadPage({ params }: { params: Params }) {
  const { slug, threadId } = await params;
  const loaded = await loadThread(slug, threadId);
  if (!loaded) notFound();
  const { supabase, project, thread } = loaded;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [postsRes, maps, disclaimer, canManageRes, primary] = await Promise.all([
    supabase
      .from('posts')
      .select(`${POST_COLUMNS}, author:users!posts_author_id_fkey(${PERSON_SELECT})`)
      .eq('thread_id', thread.id)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(500),
    getDisciplineMaps(),
    getAdviceDisclaimer(supabase),
    user
      ? supabase.rpc('can_manage_project', { p_project_id: project.id })
      : Promise.resolve({ data: false }),
    user ? getPrimaryLensSlug(supabase, user.id) : Promise.resolve(null),
  ]);

  const posts = (postsRes.data ?? []) as unknown as PostRow[];
  const postIds = posts.map((p) => p.id);

  const [reactionsRes, followRes, bookmarkRes] = await Promise.all([
    user && postIds.length
      ? supabase.from('reactions').select('post_id, kind').eq('user_id', user.id).in('post_id', postIds)
      : Promise.resolve({ data: [] }),
    user
      ? supabase.from('thread_follows').select('thread_id').eq('thread_id', thread.id).eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    user
      ? supabase
          .from('bookmarks')
          .select('item_id')
          .eq('user_id', user.id)
          .eq('item_type', 'thread')
          .eq('item_id', thread.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const mineByPost = new Map<string, ReactionKind[]>();
  for (const r of (reactionsRes.data ?? []) as { post_id: string; kind: ReactionKind }[]) {
    const list = mineByPost.get(r.post_id) ?? [];
    list.push(r.kind);
    mineByPost.set(r.post_id, list);
  }

  const canManage = canManageRes.data === true;
  const isOwner = Boolean(user && thread.author_id === user.id);
  const nextPath = `/projects/${slug}/t/${thread.id}`;

  const toView = (p: PostRow): PostView => {
    const mine = Boolean(user && p.author_id === user.id);
    const hidden = Boolean(p.hidden_at);
    const author = (p as unknown as { author: PostRow['author'] }).author;
    return {
      id: p.id,
      isOp: p.is_op,
      kind: p.kind,
      // Never ship held text to people who cannot see it.
      body: hidden && !mine ? '' : p.body,
      lens: p.lens_discipline_id != null ? (maps.idToSlug.get(p.lens_discipline_id) ?? null) : null,
      createdAt: p.created_at,
      editedAt: p.edited_at,
      authorName: p.author_id ? personName(author) : 'Earlier commenter',
      authorHandle: author?.handle ?? null,
      authorHeadline: author?.headline ?? null,
      hidden,
      deleted: Boolean(p.deleted_at),
      mine,
      counts: {
        helpful: p.helpful_count,
        insightful: p.insightful_count,
        needs_evidence: p.needs_evidence_count,
        thanks: p.thanks_count,
      },
      myReactions: mineByPost.get(p.id) ?? [],
      accepted: thread.accepted_post_id === p.id,
      disclaimerVersion: p.disclaimer_version,
    };
  };

  const op = posts.find((p) => p.is_op) ?? null;
  const rest = posts.filter((p) => !p.is_op);
  const topLevel = rest.filter((p) => !p.parent_id);
  const childrenOf = new Map<string, PostRow[]>();
  for (const p of rest) {
    if (!p.parent_id) continue;
    const list = childrenOf.get(p.parent_id) ?? [];
    list.push(p);
    childrenOf.set(p.parent_id, list);
  }
  // Accepted answer floats to the top of the replies.
  const ordered = [...topLevel].sort(
    (a, b) => Number(b.id === thread.accepted_post_id) - Number(a.id === thread.accepted_post_id)
  );

  const answerable = isAnswerable(thread.type);
  const defaultLens = pickDefaultLens(primary, ALL_LENS_SLUGS);
  const ctx: PostContext = {
    threadId: thread.id,
    signedIn: Boolean(user),
    nextPath,
    canAccept: isOwner || canManage,
    answerable,
    locked: thread.locked && !canManage,
    defaultLens,
    disclaimer: disclaimer?.body ?? FALLBACK_DISCLAIMER,
  };

  const resolved = Boolean(thread.resolved_at);
  const title = thread.is_legacy ? 'General discussion' : thread.title;
  const typeLabel = THREAD_TYPE_LABELS[thread.type] ?? 'Discussion';
  const opLens = op?.lens_discipline_id != null ? (maps.idToSlug.get(op.lens_discipline_id) ?? null) : null;
  const author = thread.author;

  // schema.org DiscussionForumPosting for search / link previews
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'DiscussionForumPosting',
    headline: title,
    url: `${siteUrl()}${nextPath}`,
    datePublished: thread.created_at,
    dateModified: thread.last_post_at,
    author: author
      ? { '@type': 'Person', name: personName(author) }
      : { '@type': 'Organization', name: 'build4good community' },
    isPartOf: { '@type': 'CreativeWork', name: project.title, url: `${siteUrl()}/projects/${slug}` },
    interactionStatistic: {
      '@type': 'InteractionCounter',
      interactionType: 'https://schema.org/CommentAction',
      userInteractionCount: thread.reply_count,
    },
    commentCount: thread.reply_count,
    ...(op && !op.hidden_at ? { text: previewText(op.body, 500) } : {}),
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      <Link
        href={`/projects/${slug}`}
        className="inline-flex min-h-10 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden />
        Back to discussion
      </Link>

      {thread.hidden_at && (
        <p role="note" className="mt-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          This thread is held for a quick moderator check, so only you can see it for now.
        </p>
      )}

      <header className="mt-2">
        <div className="flex flex-wrap items-center gap-2">
          <LensBadge slug={opLens ?? 'general'} size="md" />
          <span className="text-sm text-muted-foreground">{typeLabel}</span>
          {thread.pinned && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              <Pin className="size-3" aria-hidden /> Pinned
            </span>
          )}
          {resolved && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3" aria-hidden />
              {thread.accepted_post_id ? 'Answered' : 'Resolved'}
            </span>
          )}
          {thread.locked && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="size-3" aria-hidden /> Locked
            </span>
          )}
        </div>
        <h1 className="mt-2 font-heading text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {thread.is_legacy ? (
            'Comments posted before threaded discussions existed.'
          ) : (
            <>
              Started by {personName(author)}
              {author?.headline ? ` (${author.headline})` : ''}{' '}
              <time dateTime={thread.created_at} suppressHydrationWarning>
                {relativeTime(thread.created_at)}
              </time>
            </>
          )}
          {' · '}in{' '}
          <Link href={`/projects/${slug}`} className="hover:text-foreground hover:underline">
            {project.title}
          </Link>
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <ToggleButton
            kind="follow-thread"
            id={thread.id}
            initial={Boolean(followRes.data)}
            nextPath={nextPath}
            signedIn={Boolean(user)}
          />
          <ToggleButton
            kind="bookmark-thread"
            id={thread.id}
            initial={Boolean(bookmarkRes.data)}
            nextPath={nextPath}
            signedIn={Boolean(user)}
          />
          <FlagButton itemType="thread" itemId={thread.id} />
        </div>
        <div className="mt-3">
          <ThreadControls
            threadId={thread.id}
            pinned={thread.pinned}
            locked={thread.locked}
            resolved={resolved}
            canManage={canManage}
            canResolve={isOwner || canManage}
          />
        </div>
      </header>

      <div className="mt-8 space-y-4">
        {op ? (
          <PostCard post={toView(op)} ctx={ctx} />
        ) : (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
            The opening post is not available.
          </p>
        )}
      </div>

      <section aria-labelledby="replies-heading" className="mt-10">
        <h2 id="replies-heading" className="font-heading text-lg font-semibold">
          {thread.reply_count} {thread.reply_count === 1 ? 'reply' : 'replies'}
        </h2>
        {ordered.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
            No replies yet. Be the first to add your lens.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {ordered.map((p) => (
              <PostCard
                key={p.id}
                post={toView(p)}
                replies={(childrenOf.get(p.id) ?? []).map(toView)}
                ctx={ctx}
              />
            ))}
          </div>
        )}
      </section>

      <section id="reply" aria-label="Add your lens" className="mt-10 scroll-mt-24">
        <ReplyComposer
          threadId={thread.id}
          defaultLens={defaultLens}
          disclaimer={ctx.disclaimer}
          canAnswer={answerable}
          locked={ctx.locked}
          signedIn={Boolean(user)}
          nextPath={nextPath}
        />
      </section>
    </main>
  );
}
