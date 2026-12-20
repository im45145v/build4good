'use client';

import Link from 'next/link';
import { useActionState, useEffect, useId, useRef, useState } from 'react';
import { CornerDownRight, Lock, Send } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from 'cn';
import { createPost, type ForumState } from '@/lib/actions/forum';
import { POST_KIND_LABELS } from '@/lib/forum/templates';
import { RESTRICTION_BODY, restrictionTitle, type Restriction } from '@/lib/forum/standing';
import { postButtonLabel } from '@/lib/forum/lens';
import {
  BodyEditor,
  DisclaimerAck,
  LensPrompt,
  LensSelect,
  useDraft,
} from '@/components/forum/editor-parts';

const KIND_HELP: Record<string, string> = {
  discussion: 'A comment or thought',
  suggestion: 'Something to try or change',
  critique: 'Honest feedback on what is here',
  resource: 'A link, dataset or example',
  answer: 'A direct answer to the question',
};

/** "Add your lens": the reply composer. Works without JS (plain form + server action). */
export default function ReplyComposer({
  threadId,
  parentId,
  defaultLens,
  disclaimer,
  canAnswer,
  locked,
  signedIn,
  restriction,
  nextPath,
  onDone,
  compact = false,
}: {
  threadId: string;
  parentId?: string;
  defaultLens: string;
  disclaimer: string;
  canAnswer: boolean;
  locked: boolean;
  signedIn: boolean;
  restriction?: Restriction | null;
  nextPath: string;
  onDone?: () => void;
  compact?: boolean;
}) {
  const headingId = useId();
  const promptId = useId();
  const [lens, setLens] = useState(defaultLens);
  const [kind, setKind] = useState('discussion');
  const [ack, setAck] = useState(false);
  const [body, setBody] = useDraft(`b4g:draft:${threadId}:${parentId ?? 'top'}`);
  const statusRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [state, formAction, pending] = useActionState(
    async (prev: ForumState, fd: FormData): Promise<ForumState> => {
      const result = await createPost(prev, fd);
      if (result.ok) {
        setBody('');
        setAck(false);
        setKind('discussion');
      }
      return result;
    },
    {}
  );

  // Move focus to the result message after posting (no focus theft otherwise).
  useEffect(() => {
    if (state.ok) {
      statusRef.current?.focus();
      onDone?.();
    }
  }, [state, onDone]);

  if (locked) {
    return (
      <Alert kind="info" title="This thread is locked">
        New replies are paused. You can still read everything and react.
      </Alert>
    );
  }

  if (!signedIn) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-input bg-sunken/60 px-5 py-4">
        <div>
          <p className="font-display text-lg font-semibold">Add your lens</p>
          <p className="text-sm text-ink-2">Sign in to answer from where you stand.</p>
        </div>
        <Link href={`/login?next=${encodeURIComponent(nextPath)}`} className={buttonVariants()}>
          Sign in to reply
        </Link>
      </div>
    );
  }

  if (restriction) {
    return (
      <Alert kind="warning" title={restrictionTitle(restriction)}>
        {RESTRICTION_BODY}
      </Alert>
    );
  }

  const kinds = ['discussion', 'suggestion', 'critique', 'resource', ...(canAnswer && !parentId ? ['answer'] : [])];

  return (
    <form
      action={formAction}
      aria-labelledby={headingId}
      className={cn(
        'space-y-4 rounded-xl border bg-card',
        compact ? 'border-border p-3.5' : 'border-border p-4 shadow-md sm:p-6'
      )}
    >
      <input type="hidden" name="thread_id" value={threadId} />
      {parentId && <input type="hidden" name="parent_id" value={parentId} />}

      <div>
        <h3 id={headingId} className={cn('flex items-center gap-2 font-display font-semibold', compact ? 'text-base' : 'text-xl')}>
          {parentId && <CornerDownRight className="size-4 text-ink-3" aria-hidden />}
          {parentId ? 'Reply' : 'Add your lens'}
        </h3>
        {!parentId && <p className="t-caption mt-0.5">Say what you see from where you stand. One clear point is plenty.</p>}
      </div>

      <LensSelect value={lens} onChange={setLens} describedBy={promptId} />
      <LensPrompt lens={lens} id={promptId} />

      <fieldset>
        <legend className="text-sm font-semibold">Reply type</legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {kinds.map((k) => (
            <label
              key={k}
              title={KIND_HELP[k]}
              className={cn(
                'inline-flex h-8 cursor-pointer items-center rounded-full px-3 text-xs font-semibold ring-1 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
                kind === k
                  ? 'bg-primary text-primary-foreground ring-primary'
                  : 'bg-card text-ink-2 ring-input hover:text-foreground hover:ring-ring/60'
              )}
            >
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {POST_KIND_LABELS[k]}
            </label>
          ))}
        </div>
      </fieldset>

      <BodyEditor
        value={body}
        onChange={setBody}
        lens={lens}
        describedBy={promptId}
        rows={compact ? 3 : 6}
        textareaRef={textareaRef}
      />

      <DisclaimerAck lens={lens} disclaimer={disclaimer} checked={ack} onChange={setAck} />

      {state.error && (
        <Alert kind="danger" title="That did not post">
          {state.error} Your text is still here.
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={pending} leadingIcon={<Send aria-hidden />}>
          {pending ? 'Posting…' : postButtonLabel(lens)}
        </Button>
        <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite" className="text-sm outline-none">
          {state.ok && (
            <span className={cn('font-medium', state.held ? 'text-warning' : 'text-success')}>
              {state.message}
              {state.postId && !state.held && (
                <>
                  {' '}
                  <a href={`#post-${state.postId}`} className="underline underline-offset-2">
                    Jump to it
                  </a>
                </>
              )}
            </span>
          )}
        </div>
      </div>
    </form>
  );
}
