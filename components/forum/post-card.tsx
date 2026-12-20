'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { BadgeCheck, EyeOff, Pencil, Reply } from 'lucide-react';
import { cn } from 'cn';
import LensBadge from '@/components/forum/lens-badge';
import PostBody from '@/components/forum/post-body';
import ReactionBar, { type ReactionCounts } from '@/components/forum/reaction-bar';
import ReplyComposer from '@/components/forum/reply-composer';
import FlagButton from '@/components/flag-button';
import { relativeTime } from '@/components/project/time';
import { acceptAnswer, editPost, type ForumState } from '@/lib/actions/forum';
import { POST_KIND_LABELS } from '@/lib/forum/templates';
import { FORUM_LIMITS } from '@/lib/forum/types';
import type { ReactionKind } from '@/lib/disciplines';

export type PostView = {
  id: string;
  isOp: boolean;
  kind: string;
  body: string;
  lens: string | null;
  createdAt: string;
  editedAt: string | null;
  authorName: string;
  authorHandle: string | null;
  authorHeadline: string | null;
  hidden: boolean;
  deleted: boolean;
  mine: boolean;
  counts: ReactionCounts;
  myReactions: ReactionKind[];
  accepted: boolean;
  disclaimerVersion: string | null;
};

export type PostContext = {
  threadId: string;
  signedIn: boolean;
  nextPath: string;
  canAccept: boolean;
  answerable: boolean;
  locked: boolean;
  defaultLens: string;
  disclaimer: string;
};

function EditForm({ post, onClose }: { post: PostView; onClose: () => void }) {
  const [body, setBody] = useState(post.body);
  const [state, action, pending] = useActionState(
    (prev: ForumState, fd: FormData) => editPost(prev, fd),
    {}
  );
  useEffect(() => {
    if (state.ok) onClose();
  }, [state, onClose]);

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="post_id" value={post.id} />
      <label htmlFor={`edit-${post.id}`} className="sr-only">
        Edit your post
      </label>
      <textarea
        id={`edit-${post.id}`}
        name="body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        required
        rows={6}
        maxLength={FORUM_LIMITS.BODY_MAX}
        autoFocus
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        className="w-full resize-y rounded-xl border border-border/70 bg-background px-3 py-2 text-[15px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={pending}
          className="min-h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
        >
          {pending ? 'Saving…' : 'Save edit'}
        </button>
        <button type="button" onClick={onClose} className="min-h-9 px-2 text-sm text-muted-foreground hover:text-foreground">
          Cancel
        </button>
        {state.error && (
          <span role="alert" className="text-sm text-destructive">
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}

function AcceptButton({ post }: { post: PostView }) {
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError('');
            const r = await acceptAnswer(post.id, !post.accepted);
            if (r.error) setError(r.error);
          })
        }
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border/70 px-3 text-xs font-medium transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/10 disabled:opacity-60"
      >
        <BadgeCheck className="size-3.5" aria-hidden />
        {post.accepted ? 'Unmark answer' : 'Accept answer'}
      </button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </>
  );
}

export default function PostCard({
  post,
  replies = [],
  ctx,
  depth = 0,
}: {
  post: PostView;
  replies?: PostView[];
  ctx: PostContext;
  depth?: 0 | 1;
}) {
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);

  const hiddenForOthers = post.hidden && !post.mine;
  const canReply = depth === 0 && !post.isOp && !post.hidden && !post.deleted;
  const canEdit = post.mine && !post.hidden && !post.deleted && !ctx.locked;
  const showAccept = ctx.canAccept && ctx.answerable && depth === 0 && !post.isOp && !post.hidden && !post.deleted;

  return (
    <article
      id={`post-${post.id}`}
      aria-labelledby={`post-${post.id}-author`}
      className={cn(
        'scroll-mt-24 rounded-2xl border bg-card/50 p-4 transition-shadow target:ring-2 target:ring-primary/50 motion-reduce:transition-none sm:p-5',
        post.accepted ? 'border-emerald-500/50' : 'border-border/70',
        depth === 1 && 'bg-background'
      )}
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span id={`post-${post.id}-author`} className="text-sm font-semibold">
          {post.authorHandle ? (
            <Link href={`/u/${post.authorHandle}`} className="hover:underline">
              {post.authorName}
            </Link>
          ) : (
            post.authorName
          )}
        </span>
        {post.lens && (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            speaking as <LensBadge slug={post.lens} />
          </span>
        )}
        {!post.isOp && post.kind !== 'discussion' && (
          <span className="rounded-full border border-border/70 px-2 py-0.5 text-xs text-muted-foreground">
            {POST_KIND_LABELS[post.kind] ?? post.kind}
          </span>
        )}
        {post.accepted && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <BadgeCheck className="size-3" aria-hidden /> Accepted answer
          </span>
        )}
        <a
          href={`#post-${post.id}`}
          className="ml-auto text-xs text-muted-foreground hover:text-foreground"
          aria-label="Permalink to this post"
        >
          <time dateTime={post.createdAt} suppressHydrationWarning title={new Date(post.createdAt).toLocaleString('en')}>
            {relativeTime(post.createdAt)}
          </time>
          {post.editedAt && <span> · edited</span>}
        </a>
      </header>
      {post.authorHeadline && <p className="mt-0.5 text-xs text-muted-foreground">{post.authorHeadline}</p>}

      <div className="mt-3">
        {editing ? (
          <EditForm post={post} onClose={() => setEditing(false)} />
        ) : hiddenForOthers ? (
          <p className="flex items-center gap-2 text-sm italic text-muted-foreground">
            <EyeOff className="size-4" aria-hidden /> [hidden by moderators]
          </p>
        ) : post.deleted ? (
          <p className="text-sm italic text-muted-foreground">[deleted by author]</p>
        ) : (
          <>
            {post.hidden && (
              <p role="note" className="mb-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
                This is held for a moderator check, so only you can see it for now.
              </p>
            )}
            <PostBody text={post.body} />
            {post.disclaimerVersion && (
              <p className="mt-3 text-xs text-muted-foreground">
                Shared as peer input, not professional advice.
              </p>
            )}
          </>
        )}
      </div>

      {!hiddenForOthers && !post.deleted && !editing && (
        <footer className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <ReactionBar
            postId={post.id}
            counts={post.counts}
            mine={post.myReactions}
            isOwn={post.mine}
            signedIn={ctx.signedIn}
            nextPath={`${ctx.nextPath}#post-${post.id}`}
          />
          <div className="flex flex-wrap items-center gap-2">
            {canReply && !ctx.locked && (
              <button
                type="button"
                aria-expanded={replying}
                onClick={() => setReplying((v) => !v)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Reply className="size-3.5" aria-hidden /> Reply
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Pencil className="size-3.5" aria-hidden /> Edit
              </button>
            )}
            {showAccept && <AcceptButton post={post} />}
            {!post.mine && <FlagButton itemType="post" itemId={post.id} />}
          </div>
        </footer>
      )}

      {replies.length > 0 && (
        <div className="mt-4 space-y-3 border-l-2 border-border/60 pl-3 sm:pl-5">
          {replies.map((r) => (
            <PostCard key={r.id} post={r} ctx={ctx} depth={1} />
          ))}
        </div>
      )}

      {replying && (
        <div className="mt-4 border-l-2 border-primary/40 pl-3 sm:pl-5">
          <ReplyComposer
            threadId={ctx.threadId}
            parentId={post.id}
            defaultLens={ctx.defaultLens}
            disclaimer={ctx.disclaimer}
            canAnswer={false}
            locked={ctx.locked}
            signedIn={ctx.signedIn}
            nextPath={ctx.nextPath}
            onDone={() => setReplying(false)}
            compact
          />
        </div>
      )}
    </article>
  );
}
