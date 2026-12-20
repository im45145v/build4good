import { Megaphone } from 'lucide-react';
import MarkdownLite from '@/components/project/markdown-lite';
import { Avatar, PersonLink } from '@/components/build/person';
import { DeleteUpdateButton } from '@/components/build/delete-update-button';
import { EmptyBlock } from '@/components/build/ui';
import { relativeTime } from '@/components/project/time';
import { UPDATE_KINDS } from '@/lib/build/updates';
import type { PersonView } from '@/lib/build/types';

export type UpdateView = {
  id: string;
  kind: string;
  title: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  author: PersonView | null;
};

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
      <EmptyBlock icon={<Megaphone className="size-5" />} title="No updates yet.">
        When the team ships something or gets stuck, it shows up here.
      </EmptyBlock>
    );
  }
  return (
    <ol className="space-y-4">
      {updates.map((u) => (
        <li key={u.id}>
          <article className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5">
            <header className="flex flex-wrap items-center gap-2 text-sm">
              <Avatar person={u.author} size={28} />
              <PersonLink person={u.author} />
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{UPDATE_KINDS.find((k) => k.value === u.kind)?.label ?? 'Update'}</span>
              <time dateTime={u.created_at} title={new Date(u.created_at).toLocaleString('en')} className="text-xs text-muted-foreground">
                {relativeTime(u.created_at)}
                {u.edited_at ? ' (edited)' : ''}
              </time>
              {(canManage || userId === u.author?.id) && (
                <span className="ml-auto">
                  <DeleteUpdateButton updateId={u.id} projectId={projectId} />
                </span>
              )}
            </header>
            <h3 className="mt-2 font-semibold">{u.title}</h3>
            <MarkdownLite text={u.body} className="mt-2 space-y-2 text-sm text-muted-foreground" />
          </article>
        </li>
      ))}
    </ol>
  );
}
