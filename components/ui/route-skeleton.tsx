import { CardSkeleton, Skeleton } from '@/components/ui/skeleton';
import { Container, PageShell } from '@/components/ui/layout';

// Shared route-level fallback (used by list-style segments via their loading.tsx; detail routes deliberately have none so notFound() can return a real 404): a quiet skeleton of the usual page shape (header, then a grid of cards).
export function RouteSkeleton() {
  return (
    <PageShell aria-busy="true" aria-live="polite">
      <Container>
        <span className="sr-only">Loading…</span>
        <div className="mb-10 grid gap-3 border-b border-dashed border-input pb-6">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-2/3 max-w-md" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
        <div className="grid-cards">
          {Array.from({ length: 6 }, (_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </Container>
    </PageShell>
  );
}
