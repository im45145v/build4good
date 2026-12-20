import Link from 'next/link';

export default function ThreadNotFound() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24 text-center">
      <h1 className="font-heading text-2xl font-semibold">That thread is not here</h1>
      <p className="mt-3 text-muted-foreground">
        It may have been removed, or the link may be wrong. The rest of the discussion is still open.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-10 items-center rounded-xl border border-border/70 px-4 text-sm font-medium hover:bg-muted"
      >
        Browse ideas
      </Link>
    </main>
  );
}
