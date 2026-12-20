import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { DISCIPLINES, getDiscipline } from '@/lib/disciplines';
import { LensRing } from '@/components/brand/lens-motifs';
import { LensGlyph } from '@/components/brand/lens-motifs';
import { lensStyle } from '@/components/brand/lens-icons';
import { askLabel, type Coverage } from '@/lib/forum/lens';

/**
 * "Lenses present": a ring of the 16 lenses (filled where someone has spoken), a legend with
 * contribution counts, and inviting "Not heard yet" ask-cards that start an expert-wanted thread.
 */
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
  const max = Math.max(1, ...coverage.present.map((p) => p.count));

  return (
    <section aria-labelledby={`${idPrefix}coverage-heading`}>
      <div className="flex items-center gap-4">
        <LensRing slugs={coverage.present.map((p) => p.slug)} size={84} />
        <div className="min-w-0">
          <h2 id={`${idPrefix}coverage-heading`} className="t-h4">
            Lenses at the table
          </h2>
          <p className="t-caption mt-0.5">
            <span className="t-num font-semibold text-foreground">{coverage.present.length}</span> of {DISCIPLINES.length}{' '}
            professional angles so far
          </p>
        </div>
      </div>

      {coverage.present.length === 0 ? (
        <p className="mt-3 text-sm text-ink-2">No lens has weighed in yet. Be the first to say what you see.</p>
      ) : (
        <ul className="mt-4 grid gap-1.5">
          {coverage.present.map((p) => {
            const d = getDiscipline(p.slug);
            return (
              <li key={p.slug} style={lensStyle(p.slug)} className="flex items-center gap-2.5">
                <LensGlyph slug={p.slug} size={22} />
                <span className="w-[4.75rem] shrink-0 truncate text-[0.8125rem] font-medium">{d.short}</span>
                <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/8">
                  <span className="lens-solid block h-full rounded-full" style={{ width: `${Math.max(14, (p.count / max) * 100)}%` }} />
                </span>
                <span className="w-5 text-right text-xs t-num text-ink-2">
                  <span className="sr-only">{p.count} contributions</span>
                  <span aria-hidden>{p.count}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {coverage.missing.length > 0 && (
        <div className="mt-5">
          <h3 className="t-small font-semibold">Not heard yet</h3>
          <p className="t-caption mt-0.5">A good idea gets better with these angles.</p>
          <ul className="mt-2.5 grid gap-2">
            {coverage.missing.map((m) => {
              const d = getDiscipline(m);
              return (
                <li key={m} style={lensStyle(m)}>
                  <Link
                    href={askHref(m)}
                    className="lift group flex items-center gap-3 rounded-lg border border-dashed border-[hsl(var(--lens-h)_55%_32%/0.45)] bg-[hsl(var(--lens-h)_70%_96%)] p-2.5 transition-colors hover:border-solid hover:bg-[hsl(var(--lens-h)_70%_93%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:border-[hsl(var(--lens-h)_70%_80%/0.4)] dark:bg-[hsl(var(--lens-h)_40%_15%)] dark:hover:bg-[hsl(var(--lens-h)_40%_19%)]"
                  >
                    <LensGlyph slug={m} size={32} solid />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block text-sm font-semibold text-foreground">{askLabel(d)}</span>
                      <span className="block text-xs text-ink-2">Start a request for the {d.short} lens</span>
                    </span>
                    <ArrowUpRight aria-hidden className="size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
