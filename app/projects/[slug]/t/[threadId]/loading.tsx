import { Container, PageShell } from '@/components/ui/layout';
import { Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <PageShell aria-busy="true" aria-label="Loading thread">
      <Container>
        <Skeleton className="h-4 w-64" />
        <Skeleton className="mt-6 h-6 w-32 rounded-full" />
        <Skeleton className="mt-4 h-12 w-3/4" />
        <Skeleton className="mt-3 h-4 w-1/3" />
        <Skeleton className="mt-10 h-32 w-full max-w-3xl rounded-xl" />
        <Skeleton className="mt-4 h-28 w-full max-w-3xl rounded-xl" />
        <Skeleton className="mt-4 h-28 w-full max-w-3xl rounded-xl" />
      </Container>
    </PageShell>
  );
}
