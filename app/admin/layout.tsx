import type { Metadata } from 'next';
import { ShieldCheck } from 'lucide-react';
import AdminTabs, { type AdminCounts } from '@/components/admin/admin-tabs';
import { RoleBadge } from '@/components/admin/ui';
import { Container, PageShell } from '@/components/ui/layout';
import { requireStaffPage } from './guard';

export const metadata: Metadata = {
  title: 'Admin — build4good',
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { role, supabase } = await requireStaffPage('/admin/flags');
  const isAdmin = role === 'admin';

  // Open work per tab, shown as badges. Head-only counts; any failure just hides that badge.
  const nowIso = new Date().toISOString();
  const [flags, sanctions, creds, skills, tags] = await Promise.all([
    supabase.from('flag_queue').select('item_id', { count: 'exact', head: true }),
    supabase
      .from('user_sanctions')
      .select('id', { count: 'exact', head: true })
      .is('revoked_at', null)
      .neq('kind', 'warning')
      .or(`ends_at.is.null,ends_at.gt.${nowIso}`),
    isAdmin
      ? supabase.from('attestations').select('id', { count: 'exact', head: true }).eq('status', 'pending_verification')
      : null,
    isAdmin ? supabase.from('skill_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending') : null,
    isAdmin ? supabase.from('tag_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending') : null,
  ]);
  const counts: AdminCounts = {
    '/admin/flags': flags.count ?? 0,
    '/admin/sanctions': sanctions.count ?? 0,
    '/admin/verification': creds?.count ?? 0,
    '/admin/skills': skills?.count ?? 0,
    '/admin/tags': tags?.count ?? 0,
  };

  return (
    <PageShell>
      <Container>
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground ring-1 ring-primary/15">
            <ShieldCheck aria-hidden className="size-5" />
          </span>
          <div className="grid gap-0.5">
            <div className="flex items-center gap-2">
              <p className="t-h3">Control room</p>
              <RoleBadge admin={isAdmin} moderator={!isAdmin} />
            </div>
            <p className="t-small text-ink-2">
              {isAdmin
                ? 'Reports, members, credentials and the community taxonomy. Everything is logged and reversible.'
                : 'Review reports and look after members. Everything is logged and reversible.'}
            </p>
          </div>
        </div>
        <AdminTabs role={role} counts={counts} />
        <div className="pt-8">{children}</div>
      </Container>
    </PageShell>
  );
}
