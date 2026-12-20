'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from 'cn';

const TABS = [
  { href: '/admin/flags', label: 'Reports', admin: false },
  { href: '/admin/hidden', label: 'Hidden', admin: false },
  { href: '/admin/sanctions', label: 'Sanctions', admin: false },
  { href: '/admin/users', label: 'Members', admin: false },
  { href: '/admin/log', label: 'Log', admin: false },
  { href: '/admin/verification', label: 'Credentials', admin: true },
  { href: '/admin/skills', label: 'Skills', admin: true },
  { href: '/admin/tags', label: 'Tags', admin: true },
];

export default function AdminTabs({ role }: { role: 'admin' | 'moderator' }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin sections" className="-mx-1 flex gap-1 overflow-x-auto border-b border-border/70 px-1">
      {TABS.filter((t) => !t.admin || role === 'admin').map((tab) => {
        const active = pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              '-mb-px shrink-0 border-b-2 px-4 py-2 text-sm transition-colors',
              active ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
