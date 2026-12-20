import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { respondToInvitation } from '@/lib/actions/lifecycle';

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
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Invitations</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Nobody is added to a team or given a role without saying yes. Invitations expire after 30 days.
      </p>
      {rows.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground">No pending invitations.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="rounded-xl border border-border/70 p-4">
              <p className="text-sm">
                <span className="font-medium">{r.inviter?.name ?? r.inviter?.handle ?? 'A maintainer'}</span> invited you to{' '}
                {KIND_TEXT[r.kind] ?? 'join'}{' '}
                {r.project ? (
                  <>
                    on <Link href={`/projects/${r.project.slug}`} className="underline underline-offset-2">{r.project.title}</Link>
                  </>
                ) : null}
                .
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Role shown on your profile: {r.role_label}</p>
              <div className="mt-3 flex gap-2">
                <form action={accept}>
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className="h-8 rounded-lg bg-primary px-3 text-xs text-primary-foreground">Accept</button>
                </form>
                <form action={decline}>
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className="h-8 rounded-lg border border-border/70 px-3 text-xs hover:bg-muted">Decline</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
