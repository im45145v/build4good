export default function Loading() {
  const bar = 'animate-pulse rounded-md bg-muted';
  return (
    <main
      className="mx-auto max-w-6xl px-6 py-12"
      aria-busy="true"
      aria-label="Loading idea"
    >
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <div className="flex gap-2">
            <div className={`${bar} h-6 w-20 rounded-full`} />
            <div className={`${bar} h-6 w-16 rounded-full`} />
          </div>
          <div className={`${bar} mt-5 h-9 w-3/4`} />
          <div className={`${bar} mt-4 h-5 w-full`} />
          <div className={`${bar} mt-2 h-5 w-2/3`} />
          <div className={`${bar} mt-8 h-10 w-full`} />
          <div className="mt-8 space-y-2">
            <div className={`${bar} h-4 w-full`} />
            <div className={`${bar} h-4 w-full`} />
            <div className={`${bar} h-4 w-5/6`} />
          </div>
        </div>
        <div className={`${bar} h-64 rounded-2xl`} />
      </div>
    </main>
  );
}
