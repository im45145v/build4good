// Contribution ledger copy. Non-code work counts as much as code (see COPY_AND_TONE.md).
import { ideaHref } from './links';

export type LedgerRow = {
  id: string;
  kind: string;
  note: string | null;
  weight: number;
  created_at: string;
  project?: { slug: string; title: string } | null;
  discipline?: { slug: string; label: string } | null;
};

export const LEDGER_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'answer_accepted', label: 'Accepted replies' },
  { key: 'task_done', label: 'Work done' },
  { key: 'update_posted', label: 'Updates' },
  { key: 'manual', label: 'Credited by maintainers' },
] as const;
export type LedgerFilter = (typeof LEDGER_FILTERS)[number]['key'];

export function ledgerSentence(r: LedgerRow): { text: string; href: string } {
  const on = r.project?.title ? ` on ${r.project.title}` : '';
  const href = ideaHref(r.project?.slug);
  switch (r.kind) {
    case 'answer_accepted':
      return { text: `Reply accepted${on}`, href };
    case 'task_done':
      return { text: `Finished a need${on}`, href };
    case 'update_posted':
      return { text: `Posted an update${on}`, href };
    case 'manual':
      return { text: r.note ? `${r.note}${on}` : `Credited${on}`, href };
    default:
      return { text: `Contributed${on}`, href };
  }
}

export type LedgerSummary = { replies: number; needs: number; updates: number; credited: number; total: number };

export function summariseLedger(rows: { kind: string }[]): LedgerSummary {
  const s: LedgerSummary = { replies: 0, needs: 0, updates: 0, credited: 0, total: rows.length };
  for (const r of rows) {
    if (r.kind === 'answer_accepted') s.replies += 1;
    else if (r.kind === 'task_done') s.needs += 1;
    else if (r.kind === 'update_posted') s.updates += 1;
    else if (r.kind === 'manual') s.credited += 1;
  }
  return s;
}
