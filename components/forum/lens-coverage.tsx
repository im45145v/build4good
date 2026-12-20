import Link from 'next/link';
import { UserPlus } from 'lucide-react';
import LensBadge from '@/components/forum/lens-badge';
import { askLabel, type Coverage } from '@/lib/forum/lens';
import { getDiscipline } from '@/lib/disciplines';

/** "Lenses present": who has weighed in, and which high-value lenses are still missing. */
export default function LensCoverage({
  slug,
  coverage,
  signedIn,
  idPrefix = '',
}: {
  slug: string;
  coverage: Coverage;
  signedIn: boolean;
  idPrefix?: string;
}) {
  const askHref = (lens: string) => {
    const href = `/projects/${slug}/t/new?type=expert_wanted&wanted=${lens}`;
    return signedIn ? href : `/login?next=${encodeURIComponent(href)}`;
  };

  return (
    <section aria-labelledby={`${idPrefix}coverage-heading`}>
      <h2
        id={`${idPrefix}coverage-heading`}
        className="text-xs font-medium uppercase tracking-wide text-muted-foreground"
      >
        Lenses present
      </h2>
      {coverage.present.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          No lens has weighed in yet. Be the first to say what you see.
        </p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {coverage.present.map((p) => (
            <li key={p.slug} className="inline-flex items-center gap-1">
              <LensBadge slug={p.slug} />
              <span className="text-xs tabular-nums text-muted-foreground">
                <span className="sr-only">{p.count} contributions</span>
                <span aria-hidden>{p.count}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {coverage.missing.length > 0 && (
        <div className="mt-3">
          <p className="text-xs text-muted-foreground">
            Not heard yet:{' '}
            {coverage.missing.map((m) => getDiscipline(m).short).join(', ')}.
          </p>
          <ul className="mt-2 space-y-1.5">
            {coverage.missing.map((m) => (
              <li key={m}>
                <Link
                  href={askHref(m)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary/10 px-3 text-sm font-medium text-primary transition-colors hover:bg-primary/20"
                >
                  <UserPlus className="size-4" aria-hidden />
                  {askLabel(getDiscipline(m))}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
