import Link from 'next/link';
import { LayoutDashboard, Plus, Search, Settings, ShieldCheck, Sparkles, User } from 'lucide-react';
import { Logo } from '@/components/logo';
import { buttonVariants } from '@/components/ui/button';
import ThemeToggle from '@/components/theme-toggle';
import SignOutButton from '@/components/sign-out-button';
import NavLinks from '@/components/people/nav-links';
import MobileTabs from '@/components/people/mobile-tabs';
import AccountMenu from '@/components/people/account-menu';
import NotificationBell from '@/components/notifications/notification-bell';
import { createClient } from '@/lib/supabase/server';
import { profileHref } from '@/lib/people/links';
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

type NavProfile = {
  handle: string | null;
  name: string | null;
  github_username: string | null;
  avatar_url: string | null;
  is_admin: boolean | null;
  is_moderator: boolean | null;
  onboarding_completed_at: string | null;
};

/**
 * Server component: the `user` prop (from the root layout) only says whether someone is signed in.
 * Handle, role and the unread count are read here (own-row selects; RLS scopes notifications to the caller).
 */
export default async function Nav({ user }: { user?: NavUser | null }) {
  let profile: NavProfile | null = null;
  let unread = 0;
  if (user) {
    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    let uid = claims?.claims?.sub as string | undefined;
    if (!uid) uid = (await supabase.auth.getUser()).data.user?.id;
    if (uid) {
      const [p, n] = await Promise.all([
        supabase
          .from('users')
          .select('handle, name, github_username, avatar_url, is_admin, is_moderator, onboarding_completed_at')
          .eq('id', uid)
          .maybeSingle(),
        supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null),
      ]);
      profile = (p.data as NavProfile | null) ?? null;
      unread = n.count ?? 0;
    }
  }

  const signedIn = Boolean(user);
  const label = profile?.name || profile?.handle || user?.name || user?.github_username || 'Account';
  const staff = Boolean(profile?.is_admin || profile?.is_moderator || user?.is_admin);

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="group mr-1 flex shrink-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-ring">
            <Logo className="size-6 text-primary transition-transform group-hover:-rotate-6" />
            <span className="font-heading text-lg font-semibold tracking-tight">build4good</span>
          </Link>

          <nav aria-label="Primary" className="hidden md:block">
            <NavLinks />
          </nav>

          <form action="/search" method="get" role="search" className="ml-auto hidden max-w-xs flex-1 lg:block">
            <label htmlFor="nav-search" className="sr-only">Search ideas, needs and people</label>
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted-foreground" />
              <input
                id="nav-search"
                name="q"
                type="search"
                placeholder="Search"
                maxLength={100}
                autoComplete="off"
                className="h-8 w-full rounded-lg border border-input bg-transparent pl-8 pr-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>
          </form>

          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <Link href="/search" aria-label="Search" className="inline-flex size-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring lg:hidden">
              <Search aria-hidden="true" className="size-4" />
            </Link>
            <Link href="/projects/new" className={cn(buttonVariants({ size: 'sm' }), 'hidden gap-1 sm:inline-flex')}>
              <Plus aria-hidden="true" className="size-3.5" />
              Post an idea
            </Link>
            {signedIn && <NotificationBell initial={unread} />}
            <ThemeToggle />
            {signedIn ? (
              <AccountMenu label={label} avatarUrl={profile?.avatar_url ?? user?.avatar_url}>
                <Link href={profileHref(profile?.handle)} className={item}>
                  <User aria-hidden="true" className="size-3.5" />
                  Profile
                </Link>
                <Link href="/me" className={item}>
                  <LayoutDashboard aria-hidden="true" className="size-3.5" />
                  My dashboard
                </Link>
                <Link href="/settings" className={item}>
                  <Settings aria-hidden="true" className="size-3.5" />
                  Settings
                </Link>
                {profile && !profile.onboarding_completed_at && (
                  <Link href="/welcome" className={cn(item, 'text-primary')}>
                    <Sparkles aria-hidden="true" className="size-3.5" />
                    Finish setup
                  </Link>
                )}
                {staff && (
                  <Link href="/admin/flags" className={item}>
                    <ShieldCheck aria-hidden="true" className="size-3.5" />
                    {profile?.is_admin || user?.is_admin ? 'Admin' : 'Moderation'}
                  </Link>
                )}
                <SignOutButton className={cn(item, 'text-muted-foreground')} />
              </AccountMenu>
            ) : (
              <Link href="/login" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>
      <MobileTabs signedIn={signedIn} />
    </>
  );
}
