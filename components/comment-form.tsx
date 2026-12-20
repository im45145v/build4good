'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Lightbulb } from 'lucide-react';
import { cn } from 'cn';
import { addComment } from '@/lib/actions/projects';

const MAX = 5000;

function Submit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 disabled:opacity-60"
    >
      {pending ? 'Posting…' : 'Post comment'}
    </button>
  );
}

export default function CommentForm({
  projectId,
  slug,
}: {
  projectId: string;
  slug: string;
}) {
  const [text, setText] = useState('');
  const over = text.length > MAX;

  return (
    <form action={addComment} className="flex flex-col gap-3">
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="slug" value={slug} />
      <div>
        <label htmlFor="comment-body" className="sr-only">
          Comment
        </label>
        <textarea
          id="comment-body"
          name="body"
          required
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={over}
          placeholder="Add a comment or a suggestion…  (**bold**, *italic*, `code`, - lists)"
          className="w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring"
        />
        <p
          className={cn(
            'mt-1 text-right text-xs tabular-nums',
            over ? 'text-destructive' : 'text-muted-foreground'
          )}
        >
          {text.length}/{MAX}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            name="is_suggestion"
            className="size-4 rounded border-border accent-[var(--primary)]"
          />
          <Lightbulb className="size-3.5 text-primary" />
          This is a suggestion
        </label>
        <Submit disabled={over || text.trim().length === 0} />
      </div>
    </form>
  );
}
