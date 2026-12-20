export default function Loading() {
  const bar = 'animate-pulse rounded-md bg-muted motion-reduce:animate-none';
  return (
    <main
      className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12"
      aria-busy="true"
      aria-label="Loading idea"
    >
      <div className="flex gap-2">
        <div className={`${bar} h-6 w-20 rounded-full`} />
        <div className={`${bar} h-6 w-16 rounded-full`} />
      </div>
      <div className={`${bar} mt-5 h-9 w-3/4`} />
      <div className={`${bar} mt-4 h-5 w-full max-w-3xl`} />
      <div className={`${bar} mt-2 h-5 w-2/3 max-w-2xl`} />

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div>
          <div className="flex gap-3 border-b border-border/70 pb-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className={`${bar} h-5 w-20`} />
            ))}
          </div>
          <div className="mt-6 flex gap-2">
            <div className={`${bar} h-8 w-16 rounded-full`} />
            <div className={`${bar} h-8 w-20 rounded-full`} />
            <div className={`${bar} h-8 w-24 rounded-full`} />
          </div>
          <div className="mt-5 space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className={`${bar} h-24 w-full rounded-xl`} />
            ))}
          </div>
        </div>
        <div className={`${bar} hidden h-80 rounded-2xl lg:block`} />
      </div>
    </main>
  );
}
