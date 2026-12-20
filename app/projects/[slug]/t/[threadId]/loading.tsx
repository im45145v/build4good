export default function Loading() {
  const bar = 'animate-pulse rounded-md bg-muted motion-reduce:animate-none';
  return (
    <main
      className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12"
      aria-busy="true"
      aria-label="Loading thread"
    >
      <div className={`${bar} h-5 w-40`} />
      <div className={`${bar} mt-5 h-8 w-3/4`} />
      <div className={`${bar} mt-3 h-4 w-1/2`} />
      <div className={`${bar} mt-8 h-40 w-full rounded-2xl`} />
      <div className={`${bar} mt-4 h-28 w-full rounded-2xl`} />
      <div className={`${bar} mt-4 h-28 w-full rounded-2xl`} />
    </main>
  );
}
