'use client';

import { useActionState, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { Field, FormMessage, btnPrimary, fieldCls } from '@/components/build/ui';
import { postUpdate } from '@/lib/actions/build';
import type { ActionState } from '@/lib/build/server-types';
import { UPDATE_KINDS } from '@/lib/build/updates';

const TEMPLATE = 'What changed:\n\nWhat is next:\n\nWhere we are stuck:';

export default function UpdateComposer({ projectId, nudge }: { projectId: string; nudge?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(postUpdate, {});
  const [body, setBody] = useState('');
  const [seen, setSeen] = useState(state);
  const [resetKey, setResetKey] = useState(0);
  if (seen !== state) {
    // a new action result arrived: after a successful post, clear the form
    setSeen(state);
    if (state.ok) {
      setBody('');
      setResetKey((k) => k + 1);
    }
  }

  return (
    <form key={resetKey} action={action} className="space-y-3 rounded-2xl border border-border/70 p-4 sm:p-5">
      <input type="hidden" name="project_id" value={projectId} />
      <h3 className="flex items-center gap-2 font-semibold">
        <Megaphone aria-hidden className="size-4" />
        Post an update
      </h3>
      {nudge && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{nudge}</p>}
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <Field id="upd-title" label="Headline">
          <input id="upd-title" name="title" required minLength={3} maxLength={140} placeholder="Prototype is ready for testing" className={fieldCls} />
        </Field>
        <Field id="upd-kind" label="Type">
          <select id="upd-kind" name="kind" defaultValue="progress" className={fieldCls}>
            {UPDATE_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field id="upd-body" label="Details" hint="Short is fine. **bold**, *italic*, lists and links work. Three lines is a good update.">
        <textarea id="upd-body" name="body" required rows={5} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} className={fieldCls} />
      </Field>
      <FormMessage error={state.error} message={state.message} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? 'Posting…' : 'Post update'}
        </button>
        {body === '' && (
          <button type="button" onClick={() => setBody(TEMPLATE)} className="min-h-10 rounded-lg px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            Use the 3-line template
          </button>
        )}
      </div>
    </form>
  );
}
