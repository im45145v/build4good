import Link from 'next/link';
import { Plus } from 'lucide-react';
import { EmptyState as BrandEmptyState } from '@/components/ui/empty-state';
import { buttonVariants } from '@/components/ui/button';

export default function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <BrandEmptyState
      art={filtered ? 'no-results' : 'threads'}
      title={filtered ? 'No ideas match those filters' : 'No ideas yet'}
      description={filtered ? 'Try clearing a filter, or plant the idea yourself.' : 'Be the first to plant one.'}
      action={
        <>
          {filtered && (
            <Link href="/?view=all" className={buttonVariants({ variant: 'outline' })}>
              Clear filters
            </Link>
          )}
          <Link href="/projects/new" className={buttonVariants()}>
            <Plus aria-hidden className="size-4" />
            Post an idea
          </Link>
        </>
      }
    />
  );
}
