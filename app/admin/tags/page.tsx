import type { Metadata } from 'next';
import { Check, Tag, X } from 'lucide-react';
import { approveTag, rejectTag } from '@/lib/actions/projects';
import { btnGhost, btnPrimary, Empty, PageHead, Row, Rows } from '@/components/admin/ui';
import { Avatar } from '@/components/brand/avatar';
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
    <div>
      <PageHead title="Tag requests" count={requests.length}>
        Approve a request to add it to the curated tag set. Rejected requests stay on record.
      </PageHead>

      {requests.length === 0 ? (
        <Empty>No pending tag requests. Members can ask for new tags when they post an idea.</Empty>
      ) : (
        <Rows>
          {requests.map((request) => {
            const who = request.requester?.name ?? request.requester?.handle ?? 'Someone';
            return (
              <Row key={request.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar seed={request.requester?.handle ?? who} name={who} size={36} />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-semibold"><Tag aria-hidden className="size-4 text-ink-3" />{request.label}</p>
                    <p className="t-caption truncate text-ink-3">
                      Asked by {who}
                      {emails.get(request.user_id) ? `, ${emails.get(request.user_id)}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <form action={approveTag}>
                    <input type="hidden" name="request_id" value={request.id} />
                    <button type="submit" className={btnPrimary}><Check aria-hidden />Approve</button>
                  </form>
                  <form action={rejectTag}>
                    <input type="hidden" name="request_id" value={request.id} />
                    <button type="submit" className={btnGhost}><X aria-hidden />Reject</button>
                  </form>
                </div>
              </Row>
            );
          })}
        </Rows>
      )}
    </div>
  );
}
