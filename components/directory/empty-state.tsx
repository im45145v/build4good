import Link from 'next/link';
import { Plus } from 'lucide-react';

export default function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div className="rounded-2xl border border-dashed border-border/70 p-10 text-center">
      <svg
        viewBox="0 0 160 120"
        role="img"
        aria-label="A seedling growing from a small mound of soil"
        className="mx-auto h-28 w-auto text-primary"
      >
        <ellipse cx="80" cy="104" rx="46" ry="8" className="fill-muted" />
        <path d="M80 102V60" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M80 62c0-16 13-29 29-29 0 16-13 29-29 29Z" fill="currentColor" opacity="0.85" />
        <path d="M80 76c0-12-10-22-22-22 0 12 10 22 22 22Z" fill="currentColor" opacity="0.55" />
        <circle cx="38" cy="40" r="2.5" fill="currentColor" opacity="0.4" />
        <circle cx="128" cy="62" r="2" fill="currentColor" opacity="0.4" />
        <circle cx="116" cy="22" r="1.5" fill="currentColor" opacity="0.4" />
      </svg>
      <p className="mt-4 font-medium">
        {filtered ? 'No ideas match those filters.' : 'No ideas yet.'}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {filtered
          ? 'Try clearing a filter, or plant the idea yourself.'
          : 'Be the first to plant one.'}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-4">
        {filtered && (
          <Link href="/" className="text-sm text-muted-foreground hover:text-foreground hover:underline">
            Clear filters
          </Link>
        )}
        <Link
          href="/projects/new"
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80"
        >
          <Plus className="size-4" />
          Post an idea
        </Link>
      </div>
    </div>
  );
}
