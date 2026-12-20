'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RotateCcw } from 'lucide-react';
import { Logo } from '@/components/logo';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from 'cn';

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
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-6 py-16">
      <div className="flex max-w-md flex-col items-center text-center">
        <Logo className="size-10 text-primary" />
        <h1 className="mt-5 font-heading text-2xl font-semibold tracking-tight">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          An unexpected error occurred. You can try again, or head back home.
        </p>
        {error.digest && (
          <p className="mt-3 rounded-md bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
            Error ID: {error.digest}
          </p>
        )}
        <div className="mt-6 flex gap-3">
          <Button onClick={() => reset()} className="gap-1.5">
            <RotateCcw className="size-3.5" />
            Try again
          </Button>
          <Link href="/" className={cn(buttonVariants({ variant: 'outline' }))}>
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
