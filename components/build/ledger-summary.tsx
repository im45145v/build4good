import { Award } from 'lucide-react';
import LensChip from '@/components/build/lens-chip';
import { Avatar, PersonLink } from '@/components/build/person';
import { SectionTitle } from '@/components/build/ui';
import { relativeTime } from '@/components/project/time';
import type { PersonView } from '@/lib/build/types';

export type LedgerEntry = {
  id: string;
  person: PersonView | null;
  kind: 'answer_accepted' | 'task_done' | 'update_posted' | 'manual';
  note: string | null;
  disciplineSlug: string | null;
  created_at: string;
};

export type Contributor = { person: PersonView | null; contributions: number };

const KIND_TEXT: Record<LedgerEntry['kind'], string> = {
  answer_accepted: 'Had an answer accepted',
  task_done: 'Finished a task',
  update_posted: 'Posted an update',
  manual: 'Credited by the team',
};

export default function LedgerSummary({ contributors, recent }: { contributors: Contributor[]; recent: LedgerEntry[] }) {
  return (
    <section aria-labelledby="ledger-h" className="space-y-3">
      <SectionTitle>
        <span id="ledger-h">Who has helped</span>
      </SectionTitle>
      {contributors.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Award aria-hidden className="size-4" />
          Nothing credited yet. Finished tasks, accepted answers and updates land here, so every kind of help counts.
        </p>
      ) : (
        <>
          <ul className="flex flex-wrap gap-2">
            {contributors.map((c, i) => (
              <li key={c.person?.id ?? i} className="flex items-center gap-2 rounded-full border border-border/70 py-1 pl-1 pr-3 text-sm">
                <Avatar person={c.person} size={24} />
                <PersonLink person={c.person} />
                <span className="text-xs text-muted-foreground">{c.contributions}</span>
              </li>
            ))}
          </ul>
          <ul className="divide-y divide-border/60 text-sm">
            {recent.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2">
                <PersonLink person={e.person} />
                <span className="text-muted-foreground">{e.kind === 'manual' && e.note ? e.note : KIND_TEXT[e.kind]}</span>
                {e.kind !== 'manual' && e.note && <span className="truncate text-muted-foreground">: {e.note}</span>}
                {e.disciplineSlug && <LensChip slug={e.disciplineSlug} />}
                <time dateTime={e.created_at} title={new Date(e.created_at).toLocaleString('en')} className="ml-auto text-xs text-muted-foreground">
                  {relativeTime(e.created_at)}
                </time>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
