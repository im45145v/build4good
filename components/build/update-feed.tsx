import { Flag, HandHelping, Megaphone, Rocket, StickyNote, TrendingUp, type LucideIcon } from 'lucide-react';
import MarkdownLite from '@/components/project/markdown-lite';
import { Avatar, PersonLink } from '@/components/build/person';
import { DeleteUpdateButton } from '@/components/build/delete-update-button';
import { EmptyBlock } from '@/components/build/ui';
import { relativeTime } from '@/components/project/time';
import { UPDATE_KINDS } from '@/lib/build/updates';
import type { PersonView } from '@/lib/build/types';
import { cn } from 'cn';

export type UpdateView = {
  id: string;
  kind: string;
  title: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  author: PersonView | null;
};

const KIND_STYLE: Record<string, { Icon: LucideIcon; cls: string }> = {
  progress: { Icon: TrendingUp, cls: 'border-primary/25 bg-primary-soft text-primary-soft-foreground' },
  milestone: { Icon: Flag, cls: 'border-success/30 bg-success-soft text-success' },
  release: { Icon: Rocket, cls: 'border-marker/60 bg-marker-soft text-foreground' },
  call_for_help: { Icon: HandHelping, cls: 'border-warning/35 bg-warning-soft text-warning' },
  note: { Icon: StickyNote, cls: 'border-border bg-sunken text-ink-2' },
};

/** Timeline feed: a dashed spine with a node per update. */
export default function UpdateFeed({
  updates,
  projectId,
  userId,
  canManage,
}: {
  updates: UpdateView[];
  projectId: string;
  userId: string | null;
  canManage: boolean;
}) {
  if (updates.length === 0) {
    return (
      <EmptyBlock art="threads" title="No updates yet.">
        When the team ships something or gets stuck, it shows up here.
      </EmptyBlock>
    );
  }
  return (
    <ol className="relative grid gap-5 border-l-2 border-dashed border-input pl-6 sm:pl-8">
      {updates.map((u) => {
        const k = KIND_STYLE[u.kind] ?? KIND_STYLE.note;
        const Icon = k.Icon ?? Megaphone;
        return (
          <li key={u.id} className="relative">
            <span aria-hidden className={cn('absolute -left-[2.1rem] top-3 flex size-7 items-center justify-center rounded-full border ring-4 ring-background sm:-left-[2.6rem]', k.cls)}>
              <Icon className="size-3.5" />
            </span>
            <article className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
              <header className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm">
                <Avatar person={u.author} size={28} />
                <PersonLink person={u.author} />
                <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold', k.cls)}>
                  <Icon aria-hidden className="size-3" />
                  {UPDATE_KINDS.find((x) => x.value === u.kind)?.label ?? 'Update'}
                </span>
                <time dateTime={u.created_at} title={new Date(u.created_at).toLocaleString('en')} className="t-caption">
                  {relativeTime(u.created_at)}
                  {u.edited_at ? ' (edited)' : ''}
                </time>
                {(canManage || userId === u.author?.id) && (
                  <span className="ml-auto">
                    <DeleteUpdateButton updateId={u.id} projectId={projectId} />
                  </span>
                )}
              </header>
              <h3 className="t-h4 mt-3">{u.title}</h3>
              <MarkdownLite text={u.body} className="mt-2 space-y-2 text-sm text-ink-2" />
            </article>
          </li>
        );
      })}
    </ol>
  );
}
