import Link from 'next/link';
import { cn } from 'cn';
import type { CuratedTag } from '@/lib/tags';

const base =
  'inline-flex items-center rounded-full border px-3 py-1 text-sm transition-colors';

export default function TagFilter({
  tags,
  active,
}: {
  tags: CuratedTag[];
  active?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link
        href="/"
        className={cn(
          base,
          !active
            ? 'border-primary/50 bg-primary/15 text-foreground'
            : 'border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground'
        )}
      >
        All
      </Link>
      {tags.map((tag) => (
        <Link
          key={tag.slug}
          href={`/?tag=${tag.slug}`}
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
    </div>
  );
}