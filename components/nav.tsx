import Link from 'next/link';
import { ChevronDown, Lightbulb, ShieldCheck, User } from 'lucide-react';
import { Logo } from '@/components/logo';
import { buttonVariants } from '@/components/ui/button';
import ThemeToggle from '@/components/theme-toggle';
import SignOutButton from '@/components/sign-out-button';
import { cn } from 'cn';

export type NavUser = {
  email?: string | null;
  name?: string | null;
  github_username?: string | null;
  avatar_url?: string | null;
  is_admin?: boolean | null;
};

const item =
  'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring';

export default function Nav({ user }: { user: NavUser | null }) {
  const label = user?.name || user?.github_username || user?.email || 'Account';
  const profileHref = user?.github_username ? `/u/${user.github_username}` : '/me';

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
        <Link href="/" className="group flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-ring">
          <Logo className="size-6 text-primary transition-transform group-hover:-rotate-6" />
          <span className="font-heading text-lg font-semibold tracking-tight">
            build4good
          </span>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/about"
            className="hidden rounded-lg px-2 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground sm:block"
          >
            About
          </Link>
          {user?.is_admin && (
            <Link
              href="/admin/flags"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ShieldCheck aria-hidden="true" className="size-3.5" />
              Admin
            </Link>
          )}
          <ThemeToggle />

          {user ? (
            <details className="group/menu relative">
              <summary
                className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-border/70 py-1 pl-1 pr-2 text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden"
                aria-label={`Account menu for ${label}`}
              >
                {user.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatar_url}
                    alt=""
                    width={24}
                    height={24}
                    className="size-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary/15 text-xs font-medium text-primary">
                    {label.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden max-w-[9rem] truncate sm:block">{label}</span>
                <ChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground transition-transform group-open/menu:rotate-180" />
              </summary>
              <div className="absolute right-0 mt-2 w-48 rounded-xl border border-border/70 bg-popover p-1 shadow-lg">
                <Link href={profileHref} className={item}>
                  <User aria-hidden="true" className="size-3.5" />
                  Profile
                </Link>
                <Link href="/me" className={item}>
                  <Lightbulb aria-hidden="true" className="size-3.5" />
                  My ideas
                </Link>
                <SignOutButton className={cn(item, 'text-muted-foreground')} />
              </div>
            </details>
          ) : (
            <Link
              href="/login"
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
            >
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
