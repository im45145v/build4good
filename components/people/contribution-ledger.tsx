import Link from 'next/link';
import { ledgerSentence, LEDGER_FILTERS, type LedgerFilter, type LedgerRow } from '@/lib/people/ledger';
import { LensGlyph } from '@/components/brand/lens-motifs';
import { cn } from 'cn';

function ago(iso: string): string {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en', { dateStyle: 'medium', timeZone: 'UTC' });
}

/** What someone did, as a timeline: no scores, no streaks. */
export default function ContributionLedger({
  rows,
  filter,
  basePath,
}: {
  rows: LedgerRow[];
  filter: LedgerFilter;
  basePath: string;
}) {
  const shown = rows.filter((r) => filter === 'all' || r.kind === filter).slice(0, 20);
  return (
    <div className="grid gap-4">
      <nav aria-label="Filter contributions" className="flex flex-wrap gap-2">
        {LEDGER_FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === 'all' ? basePath : `${basePath}?ledger=${f.key}`}
            scroll={false}
            aria-current={filter === f.key ? 'true' : undefined}
            className={cn(
              'inline-flex h-8 items-center rounded-full border px-3 text-[0.8125rem] font-medium transition-colors',
              filter === f.key ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-ink-2 hover:text-foreground'
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input px-5 py-6 text-sm text-ink-2">
          Nothing here yet. Accepted replies, finished needs and updates show up as they happen.
        </p>
      ) : (
        <ol className="relative grid gap-0 before:absolute before:bottom-4 before:left-[0.9375rem] before:top-4 before:w-px before:bg-border">
          {shown.map((r) => {
            const s = ledgerSentence(r);
            return (
              <li key={r.id} className="relative flex items-start gap-3.5 py-2.5">
                <LensGlyph slug={r.discipline?.slug ?? 'general'} size={31} className="relative z-10 ring-4 ring-background" />
                <div className="min-w-0 flex-1 pt-0.5 text-sm">
                  <Link href={s.href} className="font-medium hover:text-primary">{s.text}</Link>
                  {r.discipline && <p className="t-caption">{r.discipline.label}</p>}
                </div>
                <time dateTime={r.created_at} title={r.created_at} className="t-caption shrink-0 pt-1 t-num">{ago(r.created_at)}</time>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
