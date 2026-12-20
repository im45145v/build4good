import { Container, PageShell } from '@/components/ui/layout';
import { Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <PageShell aria-busy="true" aria-label="Loading idea">
      <Container>
        <Skeleton className="h-4 w-56" />
        <div className="mt-6 flex gap-2">
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-20 rounded-md" />
        </div>
        <Skeleton className="mt-5 h-14 w-3/4" />
        <Skeleton className="mt-4 h-5 w-full max-w-2xl" />
        <Skeleton className="mt-2 h-5 w-2/3 max-w-xl" />
        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div>
            <Skeleton className="h-12 w-full" />
            <div className="mt-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full rounded-xl" />
              ))}
            </div>
          </div>
          <Skeleton className="hidden h-96 rounded-xl lg:block" />
        </div>
      </Container>
    </PageShell>
  );
}
