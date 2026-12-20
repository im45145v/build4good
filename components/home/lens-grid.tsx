import Link from 'next/link';
import { LensGlyph } from '@/components/brand/lens-motifs';
import { DISCIPLINES } from '@/lib/disciplines';
import type { LensCount } from '@/lib/home/data';

/** All 16 lenses as a facet grid: glyph, name, member count. Lenses nobody holds yet read as an invitation. */
export default function LensGrid({ lenses }: { lenses: LensCount[] }) {
  const counts = new Map(lenses.map((l) => [l.slug, l.members]));
  const rows = DISCIPLINES.map((d) => ({ d, n: counts.get(d.slug) ?? 0 })).sort(
    (a, b) => b.n - a.n || a.d.short.localeCompare(b.d.short)
  );
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3 lg:grid-cols-4">
      {rows.map(({ d, n }) => (
        <li key={d.slug} className="bg-card">
          <Link
            href={`/people?lens=${d.slug}`}
            aria-label={`${d.label}: ${n} ${n === 1 ? 'person' : 'people'}`}
            className="group relative flex h-full items-center gap-3 p-3.5 transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:p-4"
          >
            <LensGlyph slug={d.slug} size={40} solid={n > 0} className={n === 0 ? 'opacity-60' : undefined} />
            <span className="min-w-0 flex-1">
              <span className="t-h4 block truncate group-hover:text-primary">{d.short}</span>
              <span className="t-caption block t-num">{n > 0 ? `${n} ${n === 1 ? 'person' : 'people'}` : 'Be the first'}</span>
            </span>
            <span
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-[hsl(var(--lens-h)_62%_52%)]"
              style={{ ['--lens-h' as string]: d.hue, transform: `scaleX(${n / max})` } as React.CSSProperties}
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
