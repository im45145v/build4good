import Link from 'next/link';
import { cn } from 'cn';
import type { CuratedTag } from '@/lib/tags';
import { directoryHref, type DirectoryState } from '@/components/directory/query';

const base =
  'inline-flex items-center whitespace-nowrap rounded-md border px-2.5 py-0.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45';
const on = 'border-primary/40 bg-primary-soft font-semibold text-primary-soft-foreground';
const off = 'border-dashed border-input text-ink-2 hover:border-solid hover:text-foreground';

/** Topic tags as hash-style chips: one scrolling row on mobile, wrapping on desktop. */
export default function TagFilter({
  tags,
  active,
  state = {},
}: {
  tags: CuratedTag[];
  active?: string;
  state?: DirectoryState;
}) {
  return (
    <nav
      aria-label="Filter by tag"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [scrollbar-width:none]"
    >
      <Link href={directoryHref(state, { tag: undefined })} aria-current={!active ? 'true' : undefined} className={cn(base, !active ? on : off)}>
        All topics
      </Link>
      {tags.map((tag) => (
        <Link
          key={tag.slug}
          href={directoryHref(state, { tag: tag.slug })}
          aria-current={active === tag.slug ? 'true' : undefined}
          className={cn(base, active === tag.slug ? on : off)}
        >
          <span aria-hidden className="mr-0.5 text-ink-3">#</span>
          {tag.label}
        </Link>
      ))}
    </nav>
  );
}
