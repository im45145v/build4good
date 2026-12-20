import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Check, Tag, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { approveTag, rejectTag } from '@/lib/actions/projects';

export const metadata: Metadata = {
  title: 'Tag requests — build4good',
  description: 'Review community tag requests.',
};

type TagRequestRow = {
  id: string;
  label: string;
  created_at: string;
  requester: { name: string | null; email: string | null } | null;
};

export default async function AdminTagsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin/tags');

  const { data: profile } = await supabase
    .from('users')
    .select('is_admin')
    .eq('id', user.id)
    .single();

  if (!profile?.is_admin) notFound();

  const { data } = await supabase
    .from('tag_requests')
    .select('id, label, created_at, requester:users(name, email)')
    .eq('status', 'pending')
    .order('created_at', { ascending: true });

  const requests = (data ?? []) as unknown as TagRequestRow[];

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <header className="mb-8">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          Tag requests
        </h1>
        <p className="mt-2 text-muted-foreground">
          Approve a request to add it to the curated tag set. Rejected requests
          stay on record.
        </p>
      </header>

      {!requests || requests.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border/70 p-8 text-center text-muted-foreground">
          No pending tag requests.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {requests.map((request) => (
            <li
              key={request.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/50 p-4"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <Tag className="size-4" />
                </span>
                <div>
                  <p className="font-medium">{request.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {request.requester?.name ??
                      request.requester?.email ??
                      'Someone'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <form action={approveTag}>
                  <input
                    type="hidden"
                    name="request_id"
                    value={request.id}
                  />
                  <button
                    type="submit"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/80"
                  >
                    <Check className="size-3.5" />
                    Approve
                  </button>
                </form>
                <form action={rejectTag}>
                  <input
                    type="hidden"
                    name="request_id"
                    value={request.id}
                  />
                  <button
                    type="submit"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/70 px-3 text-xs text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <X className="size-3.5" />
                    Reject
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}