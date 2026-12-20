'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { BadgeCheck, EyeOff, Pencil, Reply, ShieldAlert, Trash2 } from 'lucide-react';
import { cn } from 'cn';
import LensBadge, { lensStyle } from '@/components/forum/lens-badge';
import { Avatar } from '@/components/brand/avatar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { lensNeedsDisclaimer } from '@/lib/forum/lens';
import PostBody from '@/components/forum/post-body';
import ReactionBar, { type ReactionCounts } from '@/components/forum/reaction-bar';
import type { Restriction } from '@/lib/forum/standing';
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
  authorId?: string | null;
  authorAvatar?: string | null;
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
  restriction?: Restriction | null;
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
        className="w-full resize-y rounded-lg border border-input bg-background px-3.5 py-3 text-[0.9375rem] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" loading={pending}>
          {pending ? 'Saving…' : 'Save edit'}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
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
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-success/35 bg-card px-3 text-xs font-semibold text-success transition-colors hover:bg-success-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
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

const ghostBtn =
  'inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-sunken hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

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
  const avatarSize = post.isOp ? 44 : depth === 1 ? 28 : 36;
  const isOp = post.isOp;
  const professional = lensNeedsDisclaimer(post.lens);

  const body = editing ? (
    <EditForm post={post} onClose={() => setEditing(false)} />
  ) : hiddenForOthers ? (
    <p className="flex items-center gap-2 text-sm italic text-ink-2">
      <EyeOff className="size-4" aria-hidden /> Held for a moderator check, so it is hidden for now.
    </p>
  ) : post.deleted ? (
    <p className="flex items-center gap-2 text-sm italic text-ink-2">
      <Trash2 className="size-4" aria-hidden /> Deleted by the author.
    </p>
  ) : (
    <>
      {post.hidden && (
        <Alert kind="warning" className="mb-3 py-2 text-xs">
          This is held for a moderator check, so only you can see it for now.
        </Alert>
      )}
      <div className={cn(depth === 1 && 'text-[0.95rem]')}>
        <PostBody text={post.body} className={isOp ? 'prose-b4g' : 'prose-b4g !text-base'} />
      </div>
      {post.disclaimerVersion && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-warning-soft px-2 py-1 text-xs text-warning">
          <ShieldAlert aria-hidden className="size-3.5" />
          Shared as peer input, not professional advice.
        </p>
      )}
    </>
  );

  return (
    <article
      id={`post-${post.id}`}
      aria-labelledby={`post-${post.id}-author`}
      style={post.lens ? lensStyle(post.lens) : undefined}
      className={cn(
        'scroll-mt-32 target:ring-2 target:ring-primary/50 motion-reduce:transition-none',
        isOp && 'relative',
        !isOp && depth === 0 && 'rounded-xl border bg-card p-4 shadow-xs sm:p-5',
        !isOp && depth === 0 && (post.accepted ? 'border-success/50 bg-success-soft/40' : 'border-border'),
        !isOp && depth === 0 && post.lens && !post.accepted && 'border-l-[5px] border-l-[hsl(var(--lens-h)_62%_52%)]',
        !isOp && depth === 0 && post.accepted && 'border-l-[5px] border-l-success',
        depth === 1 && 'rounded-lg border border-l-[3px] border-border bg-sunken/60 p-3',
        depth === 1 && (post.lens ? 'border-l-[hsl(var(--lens-h)_62%_52%)]' : 'border-l-border')
      )}
    >
      {post.accepted && (
        <p className="-mt-1 mb-3 inline-flex items-center gap-1.5 rounded-full bg-success px-2.5 py-1 text-xs font-semibold text-white dark:text-[oklch(0.2_0.04_155)]">
          <BadgeCheck className="size-3.5" aria-hidden /> Accepted answer
        </p>
      )}
      <header className="flex items-start gap-3">
        <Avatar
          seed={post.authorId ?? post.authorHandle ?? post.authorName}
          name={post.authorName}
          src={post.authorAvatar}
          lens={post.lens}
          size={avatarSize}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span id={`post-${post.id}-author`} className={cn('font-semibold', isOp ? 'text-base' : 'text-sm')}>
              {post.authorHandle ? (
                <Link href={`/u/${post.authorHandle}`} className="hover:underline">
                  {post.authorName}
                </Link>
              ) : (
                post.authorName
              )}
            </span>
            {post.lens && (
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
                speaking as <LensBadge slug={post.lens} />
              </span>
            )}
            {professional && !post.disclaimerVersion && <span className="sr-only">Professional lens</span>}
            {!isOp && post.kind !== 'discussion' && (
              <span className="rounded-full border border-input px-2 py-0.5 text-xs font-medium text-ink-2">
                {POST_KIND_LABELS[post.kind] ?? post.kind}
              </span>
            )}
            <a
              href={`#post-${post.id}`}
              className="ml-auto text-xs text-ink-3 hover:text-foreground"
              aria-label="Permalink to this post"
            >
              <time dateTime={post.createdAt} suppressHydrationWarning title={new Date(post.createdAt).toLocaleString('en')}>
                {relativeTime(post.createdAt)}
              </time>
              {post.editedAt && <span> · edited</span>}
            </a>
          </div>
          {post.authorHeadline && <p className="t-caption mt-0.5">{post.authorHeadline}</p>}
        </div>
      </header>

      <div className={cn('mt-3', depth === 0 && !isOp && 'sm:pl-12', isOp && 'sm:pl-14', depth === 1 && 'sm:pl-10')}>
        {body}

        {!hiddenForOthers && !post.deleted && !editing && (
          <footer className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-2">
            <ReactionBar
              postId={post.id}
              counts={post.counts}
              mine={post.myReactions}
              isOwn={post.mine}
              signedIn={ctx.signedIn}
              nextPath={`${ctx.nextPath}#post-${post.id}`}
            />
            <div className="flex flex-wrap items-center gap-1 sm:ml-auto">
              {canReply && !ctx.locked && (
                <button type="button" aria-expanded={replying} onClick={() => setReplying((v) => !v)} className={ghostBtn}>
                  <Reply className="size-3.5" aria-hidden /> Reply
                </button>
              )}
              {canEdit && (
                <button type="button" onClick={() => setEditing(true)} className={ghostBtn}>
                  <Pencil className="size-3.5" aria-hidden /> Edit
                </button>
              )}
              {showAccept && <AcceptButton post={post} />}
              {!post.mine && <FlagButton itemType="post" itemId={post.id} />}
            </div>
          </footer>
        )}

        {replies.length > 0 && <div className="mt-4 space-y-2.5">{replies.map((r) => <PostCard key={r.id} post={r} ctx={ctx} depth={1} />)}</div>}

        {replying && (
          <div className="mt-4">
            <ReplyComposer
              threadId={ctx.threadId}
              parentId={post.id}
              defaultLens={ctx.defaultLens}
              disclaimer={ctx.disclaimer}
              canAnswer={false}
              locked={ctx.locked}
              signedIn={ctx.signedIn}
              restriction={ctx.restriction}
              nextPath={ctx.nextPath}
              onDone={() => setReplying(false)}
              compact
            />
          </div>
        )}
      </div>
    </article>
  );
}
