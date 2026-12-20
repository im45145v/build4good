import Link from 'next/link';
import { Lightbulb } from 'lucide-react';

export default function ProjectNotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center px-6 py-24 text-center">
      <Lightbulb className="size-10 text-primary" />
      <h1 className="mt-4 font-heading text-2xl font-semibold">
        We couldn&apos;t find that idea
      </h1>
      <p className="mt-2 text-muted-foreground">
        It may have been renamed or removed. Browse what people are building, or
        post one of your own.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          href="/"
          className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80"
        >
          Browse ideas
        </Link>
        <Link
          href="/projects/new"
          className="inline-flex h-9 items-center rounded-lg border border-border/70 px-4 text-sm hover:bg-muted"
        >
          Post an idea
        </Link>
      </div>
    </main>
  );
}
