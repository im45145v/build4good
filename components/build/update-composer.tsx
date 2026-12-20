'use client';

import { useActionState, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { Field, FormMessage, btnPrimary, fieldCls } from '@/components/build/ui';
import { Alert } from '@/components/ui/alert';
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
    <form key={resetKey} action={action} className="grid gap-4 rounded-xl border border-border bg-raised p-4 shadow-sm sm:p-5">
      <input type="hidden" name="project_id" value={projectId} />
      <h3 className="t-h3 flex items-center gap-2">
        <Megaphone aria-hidden className="size-5 text-primary" />
        Post an update
      </h3>
      {nudge && (
        <Alert kind="info" title="Time for a weekly note?">
          {nudge}
        </Alert>
      )}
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
      <Field id="upd-body" label="Details" hint={<>Short is fine. **bold**, *italic*, lists and links work. <span className="t-num">{body.length}</span> / 5000</>}>
        <textarea id="upd-body" name="body" required rows={5} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} className={fieldCls} />
      </Field>
      <FormMessage error={state.error} message={state.message} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? 'Posting…' : 'Post update'}
        </button>
        {body === '' && (
          <button type="button" onClick={() => setBody(TEMPLATE)} className="min-h-10 rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45">
            Use the 3-line template
          </button>
        )}
      </div>
    </form>
  );
}
