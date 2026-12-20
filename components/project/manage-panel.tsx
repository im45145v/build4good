'use client';

import { useState, useTransition } from 'react';
import { Settings2 } from 'lucide-react';
import { changeStatus } from '@/lib/actions/lifecycle';
import { nextStatuses } from '@/lib/lifecycle';
import { STATUS_LABELS, type ProjectStatus } from '@/lib/constants';

export default function ManagePanel({
  projectId,
  status,
}: {
  projectId: string;
  status: string;
}) {
  const options = nextStatuses(status);
  const [target, setTarget] = useState('');
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  if (options.length === 0) return null;

  function apply() {
    if (!target) return;
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await changeStatus(projectId, target);
        if (result?.error) setFeedback({ ok: false, text: result.error });
        else {
          setFeedback({ ok: true, text: result?.message ?? 'Status updated.' });
          setTarget('');
        }
      } catch {
        setFeedback({ ok: false, text: 'Something went wrong. Try again.' });
      }
    });
  }

  return (
    <section
      aria-labelledby="manage-heading"
      className="rounded-2xl border border-primary/30 bg-primary/5 p-5"
    >
      <h2
        id="manage-heading"
        className="flex items-center gap-2 text-sm font-semibold"
      >
        <Settings2 className="size-4 text-primary" />
        Manage project
      </h2>
      <label
        htmlFor="status-select"
        className="mt-3 block text-xs text-muted-foreground"
      >
        Move to status
      </label>
      <div className="mt-1.5 flex gap-2">
        <select
          id="status-select"
          value={target}
          onChange={(event) => setTarget(event.target.value)}
          disabled={pending}
          className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring"
        >
          <option value="">Choose…</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {STATUS_LABELS[option as ProjectStatus]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={apply}
          disabled={!target || pending}
          className="inline-flex h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 disabled:opacity-50"
        >
          {pending ? 'Saving…' : 'Apply'}
        </button>
      </div>
      <p
        role="status"
        aria-live="polite"
        className={
          feedback
            ? `mt-2 text-xs ${feedback.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'}`
            : 'sr-only'
        }
      >
        {feedback?.text}
      </p>
    </section>
  );
}
