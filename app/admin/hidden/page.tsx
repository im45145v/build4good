import type { Metadata } from 'next';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { moderateItem } from '@/lib/actions/moderation';
import { HIDDEN_TYPES, loadHidden, type Preview } from '@/lib/people/admin-data';
import { btnGhost, Empty, ListHeading, PageHead, Row, Rows } from '@/components/admin/ui';
import { requireStaffPage } from '../guard';

export const metadata: Metadata = { title: 'Hidden content — build4good' };

const LABEL: Record<string, string> = {
  project: 'Ideas', comment: 'Comments', thread: 'Threads', post: 'Replies', need: 'Needs', update: 'Updates',
};

function HiddenRow({ p }: { p: Preview }) {
  return (
    <Row className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="grid min-w-0 flex-1 basis-64 gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {p.href ? <Link href={p.href} className="font-semibold hover:text-primary">{p.title}</Link> : <p className="font-semibold">{p.title}</p>}
          {p.context && <span className="t-caption text-ink-3">in {p.context}</span>}
        </div>
        {p.excerpt && <p className="line-clamp-2 text-sm text-ink-2">{p.excerpt}</p>}
        <p className="t-caption flex items-center gap-1.5 text-ink-3">
          <EyeOff aria-hidden className="size-3.5" />
          Reason: {p.hiddenReason || 'none given'}
        </p>
      </div>
      <form action={moderateItem}>
        <input type="hidden" name="item_type" value={p.type} />
        <input type="hidden" name="item_id" value={p.id} />
        <input type="hidden" name="hide" value="false" />
        <button type="submit" className={btnGhost}><Eye aria-hidden />Restore</button>
      </form>
    </Row>
  );
}

export default async function AdminHiddenPage() {
  const { supabase } = await requireStaffPage('/admin/hidden');
  const lists = await Promise.all(HIDDEN_TYPES.map((t) => loadHidden(supabase, t)));
  const total = lists.reduce((n, l) => n + l.length, 0);

  return (
    <div>
      <PageHead title="Hidden content" count={total}>
        Hidden items are invisible to the public. Moderators can restore anything; managers can only restore what they hid.
      </PageHead>
      {total === 0 && <Empty>Nothing is hidden. When someone hides an idea or reply, it waits here to be restored.</Empty>}
      <div className="grid gap-8">
        {HIDDEN_TYPES.map((t, i) =>
          lists[i].length === 0 ? null : (
            <section key={t} aria-labelledby={`h-${t}`}>
              <ListHeading id={`h-${t}`} count={lists[i].length}>{LABEL[t]}</ListHeading>
              <Rows>{lists[i].map((p) => <HiddenRow key={p.id} p={p} />)}</Rows>
            </section>
          )
        )}
      </div>
      {total > 0 && (
        <p className="t-caption mt-6 text-ink-3">
          Nothing hidden under: {HIDDEN_TYPES.filter((_, i) => lists[i].length === 0).map((t) => LABEL[t]).join(', ') || 'none'}.
        </p>
      )}
    </div>
  );
}
