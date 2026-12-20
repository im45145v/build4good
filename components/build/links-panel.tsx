'use client';

import { useActionState } from 'react';
import { BookOpen, ExternalLink, GitBranch, HandCoins, Link2, MessageCircle, Palette, Play, Plus, Trash2, type LucideIcon } from 'lucide-react';
import ActionButton from '@/components/build/action-button';
import { Field, FormMessage, SectionTitle, btnGhost, btnPrimary, fieldCls, detailsCls, summaryCls } from '@/components/build/ui';
import { addLink, deleteLink } from '@/lib/actions/build';
import type { ActionState } from '@/lib/build/server-types';

export type LinkView = { id: string; kind: string; label: string; url: string };

const KIND_LABELS: Record<string, string> = {
  repo: 'Repository', demo: 'Demo', docs: 'Docs', design: 'Design', chat: 'Chat', funding: 'Funding', other: 'Link',
};

const KIND_ICONS: Record<string, LucideIcon> = { repo: GitBranch, demo: Play, docs: BookOpen, design: Palette, chat: MessageCircle, funding: HandCoins };

function host(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export default function LinksPanel({
  projectId,
  links,
  canEdit,
}: {
  projectId: string;
  links: LinkView[];
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addLink, {});
  return (
    <section aria-labelledby="links-h" className="space-y-3">
      <SectionTitle count={links.length} hint="Where the work lives.">
        <span id="links-h">Links</span>
      </SectionTitle>
      {links.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input p-4 text-sm text-ink-2">
          No links yet.{canEdit ? ' Add the repo, a demo, or the doc where the work lives.' : ''}
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2.5">
          {links.map((l) => {
            const Icon = KIND_ICONS[l.kind] ?? Link2;
            return (
              <li key={l.id} className="group/link flex min-w-0 max-w-full items-center gap-2.5 rounded-xl border border-border bg-card py-2 pl-2 pr-2 shadow-xs transition-colors hover:border-ring/50 sm:max-w-[19rem]">
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                  <Icon className="size-4" />
                </span>
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 flex-1 text-sm outline-none after:absolute focus-visible:underline">
                  <span className="block truncate font-semibold">
                    {l.label} <ExternalLink aria-hidden className="inline size-3 text-ink-3" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </span>
                  <span className="block truncate text-xs text-ink-2">
                    {KIND_LABELS[l.kind] ?? 'Link'} · {host(l.url)}
                  </span>
                </a>
                {canEdit && (
                  <ActionButton
                    run={() => deleteLink(l.id, projectId)}
                    confirm={`Remove the link "${l.label}"?`}
                    className={btnGhost + ' !size-8 !p-0'}
                    ariaLabel={`Remove link ${l.label}`}
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </ActionButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && (
        <details className={detailsCls}>
          <summary className={summaryCls}>
            <Plus aria-hidden className="size-4" />
            Add a link
          </summary>
          <form action={action} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="project_id" value={projectId} />
            <Field id="link-label" label="Label">
              <input id="link-label" name="label" required maxLength={80} placeholder="Main repository" className={fieldCls} />
            </Field>
            <Field id="link-kind" label="Type">
              <select id="link-kind" name="kind" defaultValue="repo" className={fieldCls}>
                {Object.entries(KIND_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field id="link-url" label="Address">
                <input id="link-url" name="url" type="url" required maxLength={500} placeholder="https://github.com/…" className={fieldCls} />
              </Field>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <FormMessage error={state.error} message={state.message} />
              <button type="submit" disabled={pending} className={btnPrimary}>
                {pending ? 'Adding…' : 'Add link'}
              </button>
            </div>
          </form>
        </details>
      )}
    </section>
  );
}
