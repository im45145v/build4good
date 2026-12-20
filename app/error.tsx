'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RotateCcw } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Container, PageShell } from '@/components/ui/layout';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <PageShell>
      <Container size="reading" className="grid gap-8">
        <EmptyState
          art="error"
          title="That page tripped over something"
          description={
            <>
              It is on our side, and nothing you typed is lost. Try again, or head somewhere steady.
              {error.digest && (
                <span className="mt-3 block t-caption text-ink-3">
                  Reference <code className="rounded bg-sunken px-1.5 py-0.5 font-mono">{error.digest}</code>. Quote it if you report this.
                </span>
              )}
            </>
          }
          action={
            <>
              <Button onClick={() => reset()} leadingIcon={<RotateCcw aria-hidden />}>
                Try again
              </Button>
              <Link href="/" className={buttonVariants({ variant: 'outline' })}>
                Browse ideas
              </Link>
              <Link href="/help-wanted" className={buttonVariants({ variant: 'ghost' })}>
                See open needs
              </Link>
            </>
          }
        />
      </Container>
    </PageShell>
  );
}
