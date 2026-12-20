'use client';

import { useActionState } from 'react';
import { Award } from 'lucide-react';
import { Field, FormMessage, btnPrimary, fieldCls } from '@/components/build/ui';
import { creditContributor } from '@/lib/actions/build';
import type { ActionState } from '@/lib/build/server-types';
import { DISCIPLINES } from '@/lib/disciplines';

/** Managers credit work done off-platform (a legal read, a site visit). Writes to the ledger. */
export default function CreditForm({
  projectId,
  members,
}: {
  projectId: string;
  members: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(creditContributor, {});
  if (members.length === 0) return null;
  return (
    <details className="rounded-xl border border-border/70 p-4 text-sm">
      <summary className="flex min-h-10 cursor-pointer items-center gap-2 font-medium focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <Award aria-hidden className="size-4" />
        Credit someone&apos;s work
      </summary>
      <form action={action} className="mt-3 space-y-3">
        <input type="hidden" name="project_id" value={projectId} />
        <p className="text-muted-foreground">
          For work that happened off the board: a legal read, a site visit, a call. It shows on their profile.
        </p>
        <Field id="credit-who" label="Who">
          <select id="credit-who" name="user_id" required className={fieldCls}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="credit-note" label="What did they do?" hint="Up to 280 characters.">
          <input id="credit-note" name="note" required maxLength={280} placeholder="Reviewed the draft privacy notice" className={fieldCls} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="credit-lens" label="Lens">
            <select id="credit-lens" name="discipline" defaultValue="" className={fieldCls}>
              <option value="">Not specific</option>
              {DISCIPLINES.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.short}
                </option>
              ))}
            </select>
          </Field>
          <Field id="credit-weight" label="Size of the help">
            <select id="credit-weight" name="weight" defaultValue="2" className={fieldCls}>
              <option value="1">Small</option>
              <option value="2">Medium</option>
              <option value="3">Large</option>
              <option value="5">Major</option>
            </select>
          </Field>
        </div>
        <FormMessage error={state.error} message={state.message} />
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? 'Saving…' : 'Add credit'}
        </button>
      </form>
    </details>
  );
}
