export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10" aria-busy="true" aria-label="Loading needs">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
      <div className="mt-6 space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-36 animate-pulse rounded-2xl bg-muted/60" />
        ))}
      </div>
    </div>
  );
}
