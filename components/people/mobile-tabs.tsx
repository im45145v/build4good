'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HandHeart, Lightbulb, Plus, UserRound, Users } from 'lucide-react';
import { cn } from 'cn';

/** Bottom tab bar (below md). Hidden while a text area is focused so it never covers a composer. */
export default function MobileTabs({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const tabs = [
    { href: '/', label: 'Ideas', Icon: Lightbulb, active: pathname === '/' || pathname.startsWith('/projects') && pathname !== '/projects/new' },
    { href: '/needs', label: 'Needs', Icon: HandHeart, active: pathname.startsWith('/needs') },
    { href: '/projects/new', label: 'Post', Icon: Plus, active: pathname === '/projects/new', cta: true },
    { href: '/people', label: 'People', Icon: Users, active: pathname.startsWith('/people') },
    {
      href: signedIn ? '/me' : '/login',
      label: signedIn ? 'Me' : 'Sign in',
      Icon: UserRound,
      active: pathname === '/me' || pathname.startsWith('/me/') || pathname.startsWith('/settings'),
    },
  ];
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden [body:has(textarea:focus)_&]:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {tabs.map(({ href, label, Icon, active, cta }) => (
          <li key={label}>
            <Link
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                active ? 'font-medium text-primary' : 'text-muted-foreground'
              )}
            >
              {cta ? (
                <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
              ) : (
                <Icon aria-hidden="true" className="size-5" />
              )}
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
