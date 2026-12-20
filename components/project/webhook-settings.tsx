'use client';

import { useActionState } from 'react';
import { setDiscordWebhook } from '@/lib/actions/lifecycle';
import type { ActionState } from '@/lib/actions/projects';

/** Never receives or renders the stored webhook URL (it is a secret). */
export default function WebhookSettings({ projectId }: { projectId: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    setDiscordWebhook,
    {}
  );

  return (
    <details className="group mt-4 rounded-xl border border-border/70 bg-card/40 px-4 py-3">
      <summary className="cursor-pointer select-none text-sm font-medium">
        Discord notifications
      </summary>
      <form action={formAction} className="mt-3 space-y-2">
        <input type="hidden" name="project_id" value={projectId} />
        <label htmlFor="webhook-url" className="text-xs text-muted-foreground">
          Paste a Discord webhook URL to post status changes to a channel. Leave
          empty and save to clear it. The saved URL is never shown.
        </label>
        <input
          id="webhook-url"
          name="url"
          type="url"
          autoComplete="off"
          placeholder="https://discord.com/api/webhooks/…"
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring"
        />
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 disabled:opacity-60"
          >
            {pending ? 'Saving…' : 'Save webhook'}
          </button>
          <p
            role="status"
            aria-live="polite"
            className={
              state.error
                ? 'text-xs text-destructive'
                : 'text-xs text-emerald-600 dark:text-emerald-400'
            }
          >
            {state.error ?? state.message}
          </p>
        </div>
      </form>
    </details>
  );
}
