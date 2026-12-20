import Link from 'next/link';
import { Logo } from '@/components/logo';
import { buttonVariants } from '@/components/ui/button';
import { cn } from 'cn';

export default function NotFound() {
  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-6 py-16">
      <div className="flex max-w-md flex-col items-center text-center">
        <Logo className="size-10 text-primary" />
        <p className="mt-5 font-mono text-sm text-primary">404</p>
        <h1 className="mt-1 font-heading text-2xl font-semibold tracking-tight">
          This page hasn&apos;t grown yet
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          We couldn&apos;t find what you were looking for. It may have been moved,
          hidden or never planted.
        </p>
        <div className="mt-6 flex gap-3">
          <Link href="/" className={cn(buttonVariants())}>
            Browse ideas
          </Link>
          <Link
            href="/projects/new"
            className={cn(buttonVariants({ variant: 'outline' }))}
          >
            Post an idea
          </Link>
        </div>
      </div>
    </main>
  );
}
