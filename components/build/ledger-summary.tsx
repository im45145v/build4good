import { Award } from 'lucide-react';
import { LensBadge } from '@/components/brand/lens-badge';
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
    <section aria-labelledby="ledger-h" className="space-y-4">
      <SectionTitle hint="Every kind of help counts: tasks, answers, updates, off-board work. Not a leaderboard.">
        <span id="ledger-h">Who has helped</span>
      </SectionTitle>
      {contributors.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl border border-dashed border-input p-4 text-sm text-ink-2">
          <Award aria-hidden className="size-4 shrink-0" />
          Nothing credited yet. Finished tasks, accepted answers and updates land here.
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,16rem)_1fr]">
          <ul className="flex flex-wrap content-start gap-2 lg:grid lg:gap-1.5">
            {[...contributors]
              .sort((a, b) => (a.person?.name ?? '').localeCompare(b.person?.name ?? ''))
              .map((c, i) => (
                <li key={c.person?.id ?? i} className="flex items-center gap-2 rounded-full bg-card py-1 pl-1 pr-3 text-sm ring-1 ring-border">
                  <Avatar person={c.person} size={28} />
                  <PersonLink person={c.person} className="truncate" />
                  <span className="t-num ml-auto text-xs text-ink-3" title={`${c.contributions} credited`}>
                    {c.contributions}
                  </span>
                </li>
              ))}
          </ul>
          <ol className="relative grid gap-0 border-l-2 border-dashed border-input pl-5 text-sm">
            {recent.map((e) => (
              <li key={e.id} className="relative pb-4 last:pb-0">
                <span aria-hidden className="absolute -left-[1.6rem] top-1 size-2.5 rounded-full border-2 border-background bg-marker ring-1 ring-marker-foreground/30" />
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <PersonLink person={e.person} />
                  <span className="text-ink-2">{e.kind === 'manual' && e.note ? e.note : KIND_TEXT[e.kind]}</span>
                  {e.disciplineSlug && <LensBadge slug={e.disciplineSlug} size="sm" />}
                </p>
                {e.kind !== 'manual' && e.note && <p className="mt-0.5 line-clamp-2 text-ink-2">{e.note}</p>}
                <time dateTime={e.created_at} title={new Date(e.created_at).toLocaleString('en')} className="t-caption">
                  {relativeTime(e.created_at)}
                </time>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
