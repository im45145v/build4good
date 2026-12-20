import Link from 'next/link';
import { LogOut } from 'lucide-react';
import { Logo } from '@/components/logo';
import { buttonVariants } from '@/components/ui/button';
import { cn } from 'cn';

export default function Nav({ user }: { user: { email?: string | null } | null }) {
  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <Logo className="size-6 text-primary transition-transform group-hover:-rotate-6" />
          <span className="font-heading text-lg font-semibold tracking-tight">
            build4good
          </span>
        </Link>

        {user ? (
          <form action="/api/auth/logout" method="POST" className="flex items-center gap-4">
            <span className="hidden text-sm text-muted-foreground sm:block">
              {user.email}
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <LogOut className="size-3.5" />
              Log out
            </button>
          </form>
        ) : (
          <Link
            href="/login"
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}