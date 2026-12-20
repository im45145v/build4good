import type { Metadata } from 'next';
import { Check, Tag, X } from 'lucide-react';
import { approveTag, rejectTag } from '@/lib/actions/projects';
import { btnGhost, btnPrimary, Empty, PageHead } from '@/components/admin/ui';
import { requireAdminPage } from '../guard';

export const metadata: Metadata = {
  title: 'Tag requests — build4good',
  description: 'Review community tag requests.',
};

type TagRequestRow = {
  id: string;
  label: string;
  created_at: string;
  user_id: string;
  requester: { name: string | null; handle: string | null } | null;
};

export default async function AdminTagsPage() {
  const { supabase } = await requireAdminPage('/admin/tags');

  const { data } = await supabase
    .from('tag_requests')
    .select('id, label, created_at, user_id, requester:users(name, handle)')
    .eq('status', 'pending')
    .order('created_at', { ascending: true });
  const requests = (data ?? []) as unknown as TagRequestRow[];

  // Emails are no longer selectable from client roles (migration 0009): admins use the audited RPC.
  const emails = new Map<string, string>();
  if (requests.length) {
    const { data: contacts } = await supabase.rpc('admin_user_contacts', {
      p_user_ids: [...new Set(requests.map((r) => r.user_id))].slice(0, 100),
    });
    for (const c of (contacts ?? []) as { id: string; email: string }[]) emails.set(c.id, c.email);
  }

  return (
    <div className="py-8">
      <PageHead title="Tag requests">
        Approve a request to add it to the curated tag set. Rejected requests stay on record.
      </PageHead>

      {requests.length === 0 ? (
        <Empty>No pending tag requests.</Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {requests.map((request) => (
            <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/50 p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <Tag aria-hidden="true" className="size-4" />
                </span>
                <div>
                  <p className="font-medium">{request.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {request.requester?.name ?? request.requester?.handle ?? 'Someone'}
                    {emails.get(request.user_id) ? ` · ${emails.get(request.user_id)}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <form action={approveTag}>
                  <input type="hidden" name="request_id" value={request.id} />
                  <button type="submit" className={btnPrimary}><Check aria-hidden="true" className="size-3.5" />Approve</button>
                </form>
                <form action={rejectTag}>
                  <input type="hidden" name="request_id" value={request.id} />
                  <button type="submit" className={btnGhost}><X aria-hidden="true" className="size-3.5" />Reject</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
