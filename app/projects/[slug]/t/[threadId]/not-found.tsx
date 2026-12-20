import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { Container, PageShell } from '@/components/ui/layout';
import { EmptyState } from '@/components/ui/empty-state';

export default function ThreadNotFound() {
  return (
    <PageShell>
      <Container size="reading">
        <EmptyState
          art="no-results"
          title="That thread is not here"
          description="It may have been removed, or the link may be wrong. The rest of the discussion is still open."
          action={<Link href="/" className={buttonVariants()}>Browse ideas</Link>}
        />
      </Container>
    </PageShell>
  );
}
