import Link from 'next/link';
import { cn } from 'cn';
import { getDiscipline } from '@/lib/disciplines';
import { THREAD_TYPE_LABELS } from '@/lib/forum/templates';
import { threadListHref, type ThreadFilters } from '@/lib/forum/thread-query';
import { LensIcon, lensStyle } from '@/components/forum/lens-badge';

const TYPES = ['question', 'critique_request', 'expert_wanted', 'resource', 'discussion', 'retro', 'update'] as const;
const SORT_LABELS = { active: 'Active', new: 'New', unanswered: 'Unanswered' } as const;

function Chip({
  href,
  current,
  children,
  style,
}: {
  href: string;
  current: boolean;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={current ? 'true' : undefined}
      style={style}
      className={cn(
        'inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors motion-reduce:transition-none',
        current
          ? 'border-primary/60 bg-primary/15 text-foreground'
          : 'border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground'
      )}
    >
      {children}
    </Link>
  );
}

/** Server-rendered filter bar: every control is a plain link, so it works without JS. */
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
  return (
    <div className="space-y-3">
      <nav aria-label="Filter threads by type" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        <Chip href={threadListHref(slug, base, { type: null })} current={!filters.type}>
          All types
        </Chip>
        {TYPES.map((t) => (
          <Chip key={t} href={threadListHref(slug, base, { type: t })} current={filters.type === t}>
            {THREAD_TYPE_LABELS[t]}
          </Chip>
        ))}
      </nav>

      {presentLenses.length > 0 && (
        <nav aria-label="Filter threads by lens" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <Chip href={threadListHref(slug, base, { lens: null })} current={!filters.lens}>
            All lenses
          </Chip>
          {presentLenses.map((l) => (
            <Chip
              key={l}
              href={threadListHref(slug, base, { lens: l })}
              current={filters.lens === l}
              style={lensStyle(l)}
            >
              <LensIcon slug={l} className="size-3.5" />
              {getDiscipline(l).short}
            </Chip>
          ))}
        </nav>
      )}

      <nav aria-label="Sort threads" className="flex items-center gap-1.5 text-xs">
        <span className="text-muted-foreground">Sort</span>
        {(Object.keys(SORT_LABELS) as (keyof typeof SORT_LABELS)[]).map((s) => (
          <Chip key={s} href={threadListHref(slug, base, { sort: s })} current={filters.sort === s}>
            {SORT_LABELS[s]}
          </Chip>
        ))}
      </nav>
    </div>
  );
}
