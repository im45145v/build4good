import { Container, PageShell } from '@/components/ui/layout';
import { Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <PageShell>
      <Container size="wide" aria-busy="true" aria-label="Loading needs">
        <div className="mb-8 grid gap-3 border-b border-dashed border-input pb-6">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-10 w-80 max-w-full" />
          <Skeleton className="h-4 w-[34rem] max-w-full" />
        </div>
        <Skeleton className="mb-6 h-14 w-full rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex h-52 overflow-hidden rounded-xl border border-border bg-card">
              <div className="hidden w-28 shrink-0 border-r border-dashed border-input bg-sunken/60 sm:block" />
              <div className="grid flex-1 content-start gap-3 p-4">
                <Skeleton className="h-5 w-28 rounded-full" />
                <Skeleton className="h-6 w-4/5" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-2 h-9 w-32" />
              </div>
            </div>
          ))}
        </div>
      </Container>
    </PageShell>
  );
}
