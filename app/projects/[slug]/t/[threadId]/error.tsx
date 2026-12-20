'use client';

export default function ThreadError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-6 py-24 text-center" role="alert">
      <h1 className="font-heading text-2xl font-semibold">That did not load</h1>
      <p className="mt-3 text-muted-foreground">Something went wrong on our side. Try again in a moment.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 inline-flex min-h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
      >
        Try again
      </button>
    </main>
  );
}
