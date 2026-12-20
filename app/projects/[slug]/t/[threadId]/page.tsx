import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, Gavel, Lock, MessageSquarePlus, Pin } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Card } from '@/components/ui/card';
import { Container, PageShell } from '@/components/ui/layout';
import { EmptyState } from '@/components/ui/empty-state';
import { Avatar } from '@/components/brand/avatar';
import { LensRing } from '@/components/brand/lens-motifs';
import { StatusBadge } from '@/components/project/status';
import LensBadge from '@/components/forum/lens-badge';
import PostCard, { type PostContext, type PostView } from '@/components/forum/post-card';
import { getActiveRestriction } from '@/lib/forum/standing';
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
import { lensNeedsDisclaimer, pickDefaultLens } from '@/lib/forum/lens';
import { getDiscipline } from '@/lib/disciplines';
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
    .select('id, slug, title, summary, status')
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

  const [postsRes, maps, disclaimer, canManageRes, primary, restriction] = await Promise.all([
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
    getActiveRestriction(supabase, user?.id),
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
      authorId: p.author_id,
      authorAvatar: author?.avatar_url ?? null,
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
    restriction,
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

  // Who is in this thread: distinct visible authors (with the lens they spoke from) and lenses used.
  const people = new Map<string, { id: string; name: string; avatar: string | null; lens: string | null; posts: number }>();
  const lensesUsed: string[] = [];
  for (const p of posts) {
    if (p.hidden_at || p.deleted_at) continue;
    const lens = p.lens_discipline_id != null ? (maps.idToSlug.get(p.lens_discipline_id) ?? null) : null;
    if (lens && !lensesUsed.includes(lens)) lensesUsed.push(lens);
    if (!p.author_id) continue;
    const a = (p as unknown as { author: PostRow['author'] }).author;
    const cur = people.get(p.author_id);
    if (cur) {
      cur.posts += 1;
      cur.lens ??= lens;
    } else {
      people.set(p.author_id, { id: p.author_id, name: personName(a), avatar: a?.avatar_url ?? null, lens, posts: 1 });
    }
  }
  const professionalLenses = lensesUsed.filter((l) => lensNeedsDisclaimer(l));
  const canReplyHere = !ctx.locked;
  const isDecision = !thread.is_legacy && /^decision\b/i.test(thread.title);

  return (
    <PageShell>
      <Container>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />

        <Breadcrumbs
          className="mb-6"
          items={[
            { label: 'Ideas', href: '/' },
            { label: project.title, href: `/projects/${slug}` },
            { label: 'Discussion', href: `/projects/${slug}` },
            { label: title },
          ]}
        />

        {thread.hidden_at && (
          <Alert kind="warning" title="Held for a quick moderator check" className="mb-6">
            Only you can see this thread for now. It will appear for everyone once it is cleared.
          </Alert>
        )}

        <div className="layout-rail max-lg:grid-cols-[minmax(0,1fr)]">
          <div className="min-w-0">
            <header className="grid gap-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <LensBadge slug={opLens ?? 'general'} size="md" />
                <span className="font-semibold text-ink-2">{typeLabel}</span>
                {thread.pinned && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-marker px-2 py-0.5 text-xs font-semibold text-marker-foreground">
                    <Pin className="size-3" aria-hidden /> Pinned
                  </span>
                )}
                {isDecision && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                    <Gavel className="size-3" aria-hidden /> Decision
                  </span>
                )}
                {resolved && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success ring-1 ring-success/25">
                    <CheckCircle2 className="size-3" aria-hidden />
                    {thread.accepted_post_id ? 'Answered' : 'Resolved'}
                  </span>
                )}
                {thread.locked && (
                  <span className="inline-flex items-center gap-1 text-xs text-ink-2">
                    <Lock className="size-3" aria-hidden /> Locked
                  </span>
                )}
              </div>

              <h1 className="t-h1 max-w-[26ch] text-balance">{title}</h1>

              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
                {thread.is_legacy ? (
                  'Comments posted before threaded discussions existed.'
                ) : (
                  <>
                    <Avatar seed={author?.id ?? 'unknown'} name={personName(author)} src={author?.avatar_url} size={24} />
                    <span className="min-w-0">
                      <span className="text-ink-3">Started by </span>
                      <span className="font-semibold text-foreground">{personName(author)}</span>
                      {author?.headline && <span className="hidden text-ink-3 sm:inline">{` (${author.headline})`}</span>}
                    </span>
                    <span aria-hidden className="text-ink-3">·</span>
                    <time className="whitespace-nowrap" dateTime={thread.created_at} suppressHydrationWarning>
                      {relativeTime(thread.created_at)}
                    </time>
                  </>
                )}
              </p>

              <div className="flex flex-wrap items-center gap-2">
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
              <ThreadControls
                threadId={thread.id}
                pinned={thread.pinned}
                locked={thread.locked}
                resolved={resolved}
                canManage={canManage}
                canResolve={isOwner || canManage}
              />
            </header>

            <div className="mt-8 border-t border-dashed border-input pt-8">
              {op ? (
                <PostCard post={toView(op)} ctx={ctx} />
              ) : (
                <EmptyState compact art="error" title="The opening post is not available" description="It may have been removed. The replies below are still here." />
              )}
            </div>

            <section aria-labelledby="replies-heading" className="mt-12">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="replies-heading" className="t-h2">
                  <span className="t-num">{thread.reply_count}</span> {thread.reply_count === 1 ? 'reply' : 'replies'}
                </h2>
                {thread.accepted_post_id && <p className="t-caption">The accepted answer is pinned to the top.</p>}
              </div>

              {professionalLenses.length > 0 && (
                <Alert kind="info" title="Professional lenses are speaking here" className="mt-4">
                  Replies from {professionalLenses.map((l) => getDiscipline(l).short).join(', ')} are shared as peer
                  input, not formal advice. For anything that carries real risk, check with a qualified person.
                </Alert>
              )}

              {ordered.length === 0 ? (
                <EmptyState
                  className="mt-5"
                  compact
                  art="threads"
                  title="No replies yet"
                  description="Be the first to add your lens. One clear point from where you stand is plenty."
                />
              ) : (
                <div className="mt-5 space-y-4">
                  {ordered.map((p) => (
                    <PostCard key={p.id} post={toView(p)} replies={(childrenOf.get(p.id) ?? []).map(toView)} ctx={ctx} />
                  ))}
                </div>
              )}
            </section>

            <section id="reply" aria-label="Add your lens" className="mt-12 scroll-mt-24">
              <ReplyComposer
                threadId={thread.id}
                defaultLens={defaultLens}
                disclaimer={ctx.disclaimer}
                canAnswer={answerable}
                locked={ctx.locked}
                signedIn={Boolean(user)}
                restriction={restriction}
                nextPath={nextPath}
              />
            </section>
          </div>

          <aside aria-label="Thread details" className="hidden lg:sticky lg:bottom-6 lg:block lg:self-start">
            <div className="grid gap-4">
              {canReplyHere && (
                <a href="#reply" className={buttonVariants({ size: 'lg' })}>
                  <MessageSquarePlus aria-hidden className="size-4" />
                  Add your lens
                </a>
              )}
              <Card variant="default" className="p-4">
                <div className="flex items-center gap-3">
                  <LensRing slugs={lensesUsed} size={56} />
                  <div className="min-w-0">
                    <h2 className="t-h4">In this thread</h2>
                    <p className="t-caption">
                      <span className="t-num font-semibold text-foreground">{people.size}</span>{' '}
                      {people.size === 1 ? 'voice' : 'voices'} ·{' '}
                      <span className="t-num font-semibold text-foreground">{lensesUsed.length}</span>{' '}
                      {lensesUsed.length === 1 ? 'lens' : 'lenses'}
                    </p>
                  </div>
                </div>
                {people.size > 0 && (
                  <ul className="mt-4 grid gap-2.5">
                    {[...people.values()].slice(0, 8).map((m) => (
                      <li key={m.id} className="flex items-center gap-2.5">
                        <Avatar seed={m.id} name={m.name} src={m.avatar} lens={m.lens} size={28} />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}</span>
                        <span className="t-caption shrink-0">{m.lens ? getDiscipline(m.lens).short : 'General'}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card variant="sunken" className="gap-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="t-h4">From the idea</h2>
                  <StatusBadge status={project.status} />
                </div>
                <Link href={`/projects/${slug}`} className="font-display text-lg font-semibold leading-snug hover:text-primary">
                  {project.title}
                </Link>
                <p className="line-clamp-3 text-sm text-ink-2">{project.summary}</p>
                <Link href={`/projects/${slug}`} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
                  Back to the discussion
                </Link>
              </Card>
            </div>
          </aside>
        </div>

        {canReplyHere && (
          <a
            href="#reply"
            className={`${buttonVariants({ size: 'lg' })} fixed bottom-4 right-4 z-30 shadow-lg lg:hidden`}
          >
            <MessageSquarePlus aria-hidden className="size-4" />
            Reply
          </a>
        )}
      </Container>
    </PageShell>
  );
}
