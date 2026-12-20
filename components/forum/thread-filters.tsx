import Link from 'next/link';
import { cn } from 'cn';
import { getDiscipline } from '@/lib/disciplines';
import { THREAD_TYPE_LABELS } from '@/lib/forum/templates';
import { threadListHref, type ThreadFilters } from '@/lib/forum/thread-query';
import { lensStyle } from '@/components/forum/lens-badge';
import { LensGlyph } from '@/components/brand/lens-motifs';

const TYPES = ['question', 'critique_request', 'expert_wanted', 'resource', 'discussion', 'retro', 'update'] as const;
const SORT_LABELS = { active: 'Active', new: 'New', unanswered: 'Unanswered' } as const;

/** One option of a link-based segmented control (works without JS). */
function Seg({ href, current, children }: { href: string; current: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={current ? 'true' : undefined}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[0.8125rem] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none',
        current ? 'bg-card text-foreground shadow-xs ring-1 ring-border' : 'text-ink-2 hover:text-foreground'
      )}
    >
      {children}
    </Link>
  );
}

/** Server-rendered toolbar: type segmented control + sort on one row, a lens chip scroller below. */
export default function ThreadFiltersBar({
  slug,
  filters,
  presentLenses,
}: {
  slug: string;
  filters: ThreadFilters;
  presentLenses: string[];
}) {
  const base = { type: filters.type, lens: filters.lens, sort: filters.sort };
  const sortNav = (
    <nav aria-label="Sort threads" className="flex shrink-0 items-center gap-2 text-xs text-ink-2">
      <span>Sort</span>
      <span className="flex gap-0.5 rounded-lg bg-sunken p-0.5 ring-1 ring-border/60">
        {(Object.keys(SORT_LABELS) as (keyof typeof SORT_LABELS)[]).map((s) => (
          <Seg key={s} href={threadListHref(slug, base, { sort: s })} current={filters.sort === s}>
            {SORT_LABELS[s]}
          </Seg>
        ))}
      </span>
    </nav>
  );

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 rounded-xl border border-border bg-sunken/70 p-2">
      <nav
        aria-label="Filter threads by type"
        className="flex min-w-0 gap-0.5 overflow-x-auto rounded-lg bg-sunken p-0.5 ring-1 ring-border/60 [scrollbar-width:none]"
      >
        <Seg href={threadListHref(slug, base, { type: null })} current={!filters.type}>
          All
        </Seg>
        {TYPES.map((t) => (
          <Seg key={t} href={threadListHref(slug, base, { type: t })} current={filters.type === t}>
            {THREAD_TYPE_LABELS[t]}
          </Seg>
        ))}
      </nav>

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        {presentLenses.length > 0 && (
          <nav
            aria-label="Filter threads by lens"
            className="relative flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 max-sm:w-full max-sm:flex-none [scrollbar-width:none]"
          >
            <Link
              href={threadListHref(slug, base, { lens: null })}
              scroll={false}
              aria-current={!filters.lens ? 'true' : undefined}
              className={cn(
                'inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition-colors',
                !filters.lens ? 'border-foreground/70 bg-foreground text-background' : 'border-input bg-card text-ink-2 hover:text-foreground'
              )}
            >
              All lenses
            </Link>
            {presentLenses.map((l) => {
              const on = filters.lens === l;
              return (
                <Link
                  key={l}
                  href={threadListHref(slug, base, { lens: l })}
                  scroll={false}
                  aria-current={on ? 'true' : undefined}
                  style={lensStyle(l)}
                  className={cn(
                    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border pl-1 pr-3 text-xs font-semibold transition-colors',
                    on
                      ? 'border-transparent bg-[hsl(var(--lens-h)_55%_32%)] text-white dark:bg-[hsl(var(--lens-h)_70%_80%)] dark:text-[hsl(var(--lens-h)_45%_12%)]'
                      : 'border-input bg-card text-foreground/85 hover:border-[hsl(var(--lens-h)_55%_32%/0.5)]'
                  )}
                >
                  <LensGlyph slug={l} size={22} />
                  {getDiscipline(l).short}
                </Link>
              );
            })}
          </nav>
        )}
        <div className={presentLenses.length ? '' : 'ml-auto'}>{sortNav}</div>
      </div>
    </div>
  );
}
