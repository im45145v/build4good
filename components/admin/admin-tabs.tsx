'use client';

import { usePathname } from 'next/navigation';
import { Eye, Flag, Gavel, Users, ScrollText, BadgeCheck, Sparkles, Tag } from 'lucide-react';
import { TabLinks } from '@/components/ui/tab-links';

const TABS = [
  { href: '/admin/flags', label: 'Reports', icon: <Flag aria-hidden />, admin: false },
  { href: '/admin/hidden', label: 'Hidden', icon: <Eye aria-hidden />, admin: false },
  { href: '/admin/sanctions', label: 'Sanctions', icon: <Gavel aria-hidden />, admin: false },
  { href: '/admin/users', label: 'Members', icon: <Users aria-hidden />, admin: false },
  { href: '/admin/log', label: 'Log', icon: <ScrollText aria-hidden />, admin: false },
  { href: '/admin/verification', label: 'Credentials', icon: <BadgeCheck aria-hidden />, admin: true },
  { href: '/admin/skills', label: 'Skills', icon: <Sparkles aria-hidden />, admin: true },
  { href: '/admin/tags', label: 'Tags', icon: <Tag aria-hidden />, admin: true },
];

export type AdminCounts = Partial<Record<string, number>>;

export default function AdminTabs({ role, counts = {} }: { role: 'admin' | 'moderator'; counts?: AdminCounts }) {
  const pathname = usePathname();
  return (
    <TabLinks
      label="Admin sections"
      tabs={TABS.filter((t) => !t.admin || role === 'admin').map((t) => ({
        href: t.href,
        label: t.label,
        icon: t.icon,
        count: counts[t.href] || undefined,
        active: pathname.startsWith(t.href),
      }))}
    />
  );
}
