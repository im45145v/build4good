import Link from 'next/link';
import { LayoutDashboard, Plus, Search, Settings, ShieldCheck, Sparkles, User } from 'lucide-react';
import { BrandLockup } from '@/components/logo';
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
  'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring';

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
      <header className="sticky top-0 z-50 border-b border-border bg-background/85 shadow-[0_1px_0_oklch(1_0_0/0.5)_inset] backdrop-blur-xl dark:shadow-none">
        <div className="container-content flex h-16 items-center gap-3">
          <Link href="/" aria-label="build4good home" className="group mr-2 flex shrink-0 items-center rounded-md focus-visible:outline-2 focus-visible:outline-ring">
            <BrandLockup className="[&_svg]:transition-transform [&_svg]:duration-300 group-hover:[&_svg]:rotate-[-8deg] group-hover:[&_svg]:scale-105" markClassName="size-8" />
          </Link>

          <nav aria-label="Primary" className="hidden md:block">
            <NavLinks />
          </nav>

          <form action="/search" method="get" role="search" className="ml-auto hidden max-w-xs flex-1 lg:block">
            <label htmlFor="nav-search" className="sr-only">Search ideas, needs and people</label>
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <input
                id="nav-search"
                name="q"
                type="search"
                placeholder="Search"
                maxLength={100}
                autoComplete="off"
                className="h-9 w-full rounded-md border border-input bg-card pl-8 pr-2 text-sm shadow-[inset_0_1px_2px_oklch(0.3_0.04_60/0.06)] outline-none placeholder:text-ink-3 hover:border-ring/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35"
              />
            </div>
          </form>

          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <Link href="/search" aria-label="Search" className="inline-flex size-9 items-center justify-center rounded-md border border-border bg-card text-ink-2 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring lg:hidden">
              <Search aria-hidden="true" className="size-4" />
            </Link>
            <Link href="/projects/new" className={cn(buttonVariants({ size: 'sm' }), 'hidden sm:inline-flex')}>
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
