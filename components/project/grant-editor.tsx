'use client';

import { useActionState } from 'react';
import { UserPlus } from 'lucide-react';
import { grantFactEditor } from '@/lib/actions/lifecycle';
import type { ActionState } from '@/lib/actions/projects';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function GrantEditor({ projectId }: { projectId: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(grantFactEditor, {});

  return (
    <form action={formAction} className="mt-3 grid gap-1.5 rounded-xl border border-dashed border-input bg-sunken/60 p-3">
      <input type="hidden" name="project_id" value={projectId} />
      <label htmlFor="grant-identifier" className="text-sm font-semibold">
        Let someone edit the fact sheet
      </label>
      <div className="flex gap-2">
        <Input id="grant-identifier" name="identifier" required placeholder="Email or GitHub username" className="h-9 min-w-0 flex-1" />
        <Button type="submit" variant="outline" size="sm" className="h-9" loading={pending} leadingIcon={<UserPlus />}>
          {pending ? 'Granting…' : 'Grant'}
        </Button>
      </div>
      <p
        role="status"
        aria-live="polite"
        className={state.error ? 'text-xs font-medium text-destructive' : state.message ? 'text-xs font-medium text-success' : 'sr-only'}
      >
        {state.error ?? state.message}
      </p>
    </form>
  );
}
