'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from 'cn';

const LINKS = [
  { href: '/', label: 'Ideas', match: (p: string) => p === '/' || p.startsWith('/projects') },
  { href: '/needs', label: 'Needs', match: (p: string) => p.startsWith('/needs') },
  { href: '/people', label: 'People', match: (p: string) => p.startsWith('/people') || p.startsWith('/u/') },
  { href: '/about', label: 'About', match: (p: string) => p.startsWith('/about') },
];

export default function NavLinks() {
  const pathname = usePathname();
  return (
    <ul className="hidden items-center gap-1 md:flex">
      {LINKS.map((l) => {
        const active = l.match(pathname);
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                active ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
