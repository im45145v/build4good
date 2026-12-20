'use client';

import { useActionState } from 'react';
import { UserPlus } from 'lucide-react';
import { grantFactEditor } from '@/lib/actions/lifecycle';
import type { ActionState } from '@/lib/actions/projects';

export default function GrantEditor({ projectId }: { projectId: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    grantFactEditor,
    {}
  );

  return (
    <form action={formAction} className="mt-3">
      <input type="hidden" name="project_id" value={projectId} />
      <label htmlFor="grant-identifier" className="text-xs text-muted-foreground">
        Let someone edit the fact sheet
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="grant-identifier"
          name="identifier"
          required
          placeholder="Email or GitHub username"
          className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border/70 px-2.5 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-50"
        >
          <UserPlus className="size-3.5" />
          {pending ? 'Granting…' : 'Grant'}
        </button>
      </div>
      <p
        role="status"
        aria-live="polite"
        className={
          state.error
            ? 'mt-1.5 text-xs text-destructive'
            : state.message
              ? 'mt-1.5 text-xs text-emerald-600 dark:text-emerald-400'
              : 'sr-only'
        }
      >
        {state.error ?? state.message}
      </p>
    </form>
  );
}
