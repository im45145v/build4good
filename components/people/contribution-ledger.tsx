import Link from 'next/link';
import { ledgerSentence, LEDGER_FILTERS, type LedgerFilter, type LedgerRow } from '@/lib/people/ledger';
import { LensIcon } from './lens-chip';
import { cn } from 'cn';

function ago(iso: string): string {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en', { dateStyle: 'medium', timeZone: 'UTC' });
}

/** What someone did, not how they rank: no scores, no streaks. */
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
    <div>
      <nav aria-label="Filter contributions" className="mb-4 flex flex-wrap gap-2">
        {LEDGER_FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === 'all' ? basePath : `${basePath}?ledger=${f.key}`}
            scroll={false}
            aria-current={filter === f.key ? 'true' : undefined}
            className={cn(
              'inline-flex h-8 items-center rounded-full border px-3 text-xs',
              filter === f.key ? 'border-primary bg-primary/10 text-foreground' : 'border-border/70 text-muted-foreground hover:text-foreground'
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing here yet. Accepted replies, finished needs and updates show up as they happen.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-border/70 rounded-xl border border-border/70 bg-card/50">
          {shown.map((r) => {
            const s = ledgerSentence(r);
            return (
              <li key={r.id} className="flex items-start gap-3 p-3 text-sm">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted">
                  <LensIcon slug={r.discipline?.slug ?? 'general'} className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={s.href} className="hover:text-primary">{s.text}</Link>
                  {r.discipline && <span className="text-xs text-muted-foreground"> · {r.discipline.label}</span>}
                </div>
                <time dateTime={r.created_at} title={r.created_at} className="shrink-0 text-xs text-muted-foreground">{ago(r.created_at)}</time>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
