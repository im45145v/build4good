import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { Container, PageShell } from '@/components/ui/layout';
import { EmptyState } from '@/components/ui/empty-state';

export default function ProjectNotFound() {
  return (
    <PageShell>
      <Container size="reading">
        <EmptyState
          art="no-results"
          title="We couldn't find that idea"
          description="It may have been renamed or removed. Browse what people are building, or post one of your own."
          action={
            <>
              <Link href="/" className={buttonVariants()}>Browse ideas</Link>
              <Link href="/projects/new" className={buttonVariants({ variant: 'outline' })}>Post an idea</Link>
            </>
          }
        />
      </Container>
    </PageShell>
  );
}
