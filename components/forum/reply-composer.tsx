'use client';

import Link from 'next/link';
import { useActionState, useEffect, useId, useRef, useState } from 'react';
import { CornerDownRight, Lock, Send } from 'lucide-react';
import { cn } from 'cn';
import { createPost, type ForumState } from '@/lib/actions/forum';
import { POST_KIND_LABELS } from '@/lib/forum/templates';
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
      <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        <Lock className="size-4" aria-hidden />
        This thread is locked, so new replies are paused.
      </div>
    );
  }

  if (!signedIn) {
    return (
      <p className="rounded-xl border border-border/70 bg-card/40 px-4 py-3 text-sm text-muted-foreground">
        <Link href={`/login?next=${encodeURIComponent(nextPath)}`} className="text-primary hover:underline">
          Sign in
        </Link>{' '}
        to add your lens.
      </p>
    );
  }

  const kinds = ['discussion', 'suggestion', 'critique', 'resource', ...(canAnswer && !parentId ? ['answer'] : [])];

  return (
    <form
      action={formAction}
      aria-labelledby={headingId}
      className={cn(
        'space-y-3 rounded-2xl border border-border/70 bg-card/50',
        compact ? 'p-3' : 'p-4 sm:p-5'
      )}
    >
      <input type="hidden" name="thread_id" value={threadId} />
      {parentId && <input type="hidden" name="parent_id" value={parentId} />}

      <h3 id={headingId} className="flex items-center gap-2 font-heading text-base font-semibold">
        {parentId && <CornerDownRight className="size-4 text-muted-foreground" aria-hidden />}
        {parentId ? 'Reply' : 'Add your lens'}
      </h3>

      <LensSelect value={lens} onChange={setLens} describedBy={promptId} />
      <LensPrompt lens={lens} id={promptId} />

      <fieldset>
        <legend className="text-sm font-medium">Reply type</legend>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {kinds.map((k) => (
            <label
              key={k}
              title={KIND_HELP[k]}
              className={cn(
                'inline-flex min-h-9 cursor-pointer items-center rounded-full border px-3 text-xs font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                kind === k
                  ? 'border-primary/60 bg-primary/15 text-foreground'
                  : 'border-border/70 text-muted-foreground hover:border-primary/40'
              )}
            >
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
                className="sr-only"
              />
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
        rows={compact ? 3 : 5}
        textareaRef={textareaRef}
      />

      <DisclaimerAck lens={lens} disclaimer={disclaimer} checked={ack} onChange={setAck} />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
        >
          <Send className="size-4" aria-hidden />
          {pending ? 'Posting…' : postButtonLabel(lens)}
        </button>
        <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite" className="text-sm outline-none">
          {state.ok && (
            <span className="text-emerald-700 dark:text-emerald-300">
              {state.message}
              {state.postId && !state.held && (
                <>
                  {' '}
                  <a href={`#post-${state.postId}`} className="underline">
                    Jump to it
                  </a>
                </>
              )}
            </span>
          )}
        </div>
        {state.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error} Your text is still here.
          </p>
        )}
      </div>
    </form>
  );
}
