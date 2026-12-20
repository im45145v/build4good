import Link from 'next/link';
import { cn } from 'cn';
import type { CuratedTag } from '@/lib/tags';
import { directoryHref, type DirectoryState } from '@/components/directory/query';

const base =
  'inline-flex items-center rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring';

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
    <nav aria-label="Filter by tag" className="flex flex-wrap gap-2">
      <Link
        href={directoryHref(state, { tag: undefined })}
        aria-current={!active ? 'true' : undefined}
        className={cn(
          base,
          !active
            ? 'border-primary/50 bg-primary/15 text-foreground'
            : 'border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground'
        )}
      >
        All topics
      </Link>
      {tags.map((tag) => (
        <Link
          key={tag.slug}
          href={directoryHref(state, { tag: tag.slug })}
          aria-current={active === tag.slug ? 'true' : undefined}
          className={cn(
            base,
            active === tag.slug
              ? 'border-primary/50 bg-primary/15 text-foreground'
              : 'border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground'
          )}
        >
          {tag.label}
        </Link>
      ))}
    </nav>
  );
}
