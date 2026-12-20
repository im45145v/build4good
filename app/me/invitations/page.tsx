import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { respondToInvitation } from '@/lib/actions/lifecycle';
import { Avatar } from '@/components/brand/avatar';
import { Container, PageShell } from '@/components/ui/layout';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Check, X } from 'lucide-react';

export const metadata: Metadata = { title: 'Invitations — build4good', robots: { index: false } };

const KIND_TEXT: Record<string, string> = {
  member: 'join the team',
  maintainer: 'become a maintainer',
  fact_editor: 'edit the fact sheet',
};

type Row = {
  id: string;
  kind: string;
  role_label: string;
  created_at: string;
  project: { slug: string; title: string } | null;
  inviter: { name: string | null; handle: string | null } | null;
};

async function accept(formData: FormData) {
  'use server';
  await respondToInvitation(String(formData.get('id') ?? ''), true);
  redirect('/me/invitations');
}
async function decline(formData: FormData) {
  'use server';
  await respondToInvitation(String(formData.get('id') ?? ''), false);
  redirect('/me/invitations');
}

// Team and role invitations need the invitee's consent (security fix SEC-05, migration 0015).
export default async function InvitationsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/me/invitations');

  const { data } = await supabase
    .from('project_invitations')
    .select('id, kind, role_label, created_at, project:projects(slug, title), inviter:users!project_invitations_invited_by_fkey(name, handle)')
    .eq('user_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(50);
  const rows = (data ?? []) as unknown as Row[];

  return (
    <PageShell>
      <Container size="reading">
        <PageHeader
          eyebrow="Teams"
          title="Invitations"
          description="Nobody is added to a team or given a role without saying yes. Invitations expire after 30 days."
        />
        {rows.length === 0 ? (
          <EmptyState
            art="people"
            title="No pending invitations"
            description="When a maintainer invites you to a team or a role, you will see it here and can say yes or no."
            action={<Link href="/?view=all" className="text-sm font-semibold text-primary hover:underline">Find an idea to join</Link>}
          />
        ) : (
          <ul className="stagger grid gap-4">
            {rows.map((r) => {
              const who = r.inviter?.name ?? r.inviter?.handle ?? 'A maintainer';
              return (
                <li key={r.id} className="grid gap-4 rounded-xl border border-border bg-card p-5 shadow-xs sm:grid-cols-[auto_1fr_auto] sm:items-center">
                  <Avatar seed={r.inviter?.handle ?? who} name={who} size={48} />
                  <div className="min-w-0 text-sm">
                    <p className="leading-snug">
                      <span className="font-semibold">{who}</span> invited you to {KIND_TEXT[r.kind] ?? 'join'}
                      {r.project && (
                        <>
                          {' '}on <Link href={`/projects/${r.project.slug}`} className="font-semibold underline underline-offset-2 hover:text-primary">{r.project.title}</Link>
                        </>
                      )}
                      .
                    </p>
                    <p className="t-caption mt-1">Role shown on your profile: {r.role_label}</p>
                  </div>
                  <div className="flex gap-2">
                    <form action={accept}>
                      <input type="hidden" name="id" value={r.id} />
                      <Button type="submit" leadingIcon={<Check />}>Accept</Button>
                    </form>
                    <form action={decline}>
                      <input type="hidden" name="id" value={r.id} />
                      <Button type="submit" variant="outline" leadingIcon={<X />}>Decline</Button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Container>
    </PageShell>
  );
}
