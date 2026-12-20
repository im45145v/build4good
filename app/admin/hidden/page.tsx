import type { Metadata } from 'next';
import Link from 'next/link';
import { Eye } from 'lucide-react';
import { moderateItem } from '@/lib/actions/moderation';
import { HIDDEN_TYPES, loadHidden, type Preview } from '@/lib/people/admin-data';
import { btnPrimary, Card, PageHead } from '@/components/admin/ui';
import { requireStaffPage } from '../guard';

export const metadata: Metadata = { title: 'Hidden content — build4good' };

const LABEL: Record<string, string> = {
  project: 'Ideas', comment: 'Comments', thread: 'Threads', post: 'Replies', need: 'Needs', update: 'Updates',
};

function Row({ p }: { p: Preview }) {
  return (
    <Card className="flex flex-wrap items-start justify-between gap-3 p-4">
      <div className="min-w-0 flex-1">
        {p.href ? <Link href={p.href} className="font-medium hover:text-primary">{p.title}</Link> : <p className="font-medium">{p.title}</p>}
        {p.context && <span className="text-xs text-muted-foreground"> · {p.context}</span>}
        {p.excerpt && <p className="line-clamp-2 text-sm text-muted-foreground">{p.excerpt}</p>}
        <p className="mt-1 text-xs text-muted-foreground">Reason: {p.hiddenReason || 'none given'}</p>
      </div>
      <form action={moderateItem}>
        <input type="hidden" name="item_type" value={p.type} />
        <input type="hidden" name="item_id" value={p.id} />
        <input type="hidden" name="hide" value="false" />
        <button type="submit" className={btnPrimary}><Eye aria-hidden="true" className="size-3.5" />Restore</button>
      </form>
    </Card>
  );
}

export default async function AdminHiddenPage() {
  const { supabase } = await requireStaffPage('/admin/hidden');
  const lists = await Promise.all(HIDDEN_TYPES.map((t) => loadHidden(supabase, t)));

  return (
    <div className="py-8">
      <PageHead title="Hidden content">
        Hidden items are invisible to the public. Moderators can restore anything; managers can only restore what they hid.
      </PageHead>
      {HIDDEN_TYPES.map((t, i) => (
        <section key={t} aria-labelledby={`h-${t}`} className="mb-10">
          <h2 id={`h-${t}`} className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
            {LABEL[t]} ({lists[i].length})
          </h2>
          {lists[i].length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing hidden here.</p>
          ) : (
            <ul className="flex flex-col gap-3">{lists[i].map((p) => <Row key={p.id} p={p} />)}</ul>
          )}
        </section>
      ))}
    </div>
  );
}
