import Link from 'next/link';
import { Lightbulb, Search } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Container, PageShell } from '@/components/ui/layout';

export default function NotFound() {
  return (
    <PageShell>
      <Container size="reading" className="grid gap-8">
        <EmptyState
          art="no-results"
          title="This page has not grown yet"
          description={
            <>
              <span className="t-num font-semibold text-foreground">404</span>. The link may be old, the idea may have
              been hidden, or the address has a typo. Here are a few good ways back in.
            </>
          }
          action={
            <>
              <Link href="/" className={buttonVariants()}>
                Browse ideas
              </Link>
              <Link href="/search" className={buttonVariants({ variant: 'outline' })}>
                <Search aria-hidden /> Search
              </Link>
              <Link href="/projects/new" className={buttonVariants({ variant: 'ghost' })}>
                <Lightbulb aria-hidden /> Post an idea
              </Link>
            </>
          }
        />
      </Container>
    </PageShell>
  );
}
