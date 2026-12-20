'use client';

import { Button } from '@/components/ui/button';
import { Container, PageShell } from '@/components/ui/layout';
import { EmptyState } from '@/components/ui/empty-state';

export default function ThreadError({ reset }: { error: Error; reset: () => void }) {
  return (
    <PageShell>
      <Container size="reading">
        <EmptyState
          art="error"
          title="That thread did not load"
          description="Something went wrong on our side. Try again in a moment; your drafts are saved on this device."
          action={<Button onClick={reset}>Try again</Button>}
        />
      </Container>
    </PageShell>
  );
}
