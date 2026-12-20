import type { Metadata } from 'next';
import Link from 'next/link';
import { Check, EyeOff, Eye, Flag, ShieldAlert, X } from 'lucide-react';
import { moderateItem, resolveItemFlags } from '@/lib/actions/moderation';
import { hideAndResolve } from '@/components/admin/actions';
import { FLAG_CATEGORY_LABELS } from '@/lib/people/moderation';
import { loadPreviews } from '@/lib/people/admin-data';
import { btnDanger, btnGhost, btnPrimary, Card, Empty, fieldCls, PageHead, When } from '@/components/admin/ui';
import { requireStaffPage } from '../guard';

export const metadata: Metadata = { title: 'Reports — build4good' };

type QueueRow = {
  item_type: string; item_id: string; open_flags: number; reporters: number;
  categories: string[] | null; first_reported_at: string; last_reported_at: string;
};
type FlagRow = {
  item_type: string; item_id: string; reason: string; category: string | null; created_at: string;
  reporter: { name: string | null; handle: string | null } | null;
};

export default async function AdminFlagsPage() {
  const { supabase } = await requireStaffPage('/admin/flags');

  const { data: queueData } = await supabase
    .from('flag_queue')
    .select('item_type, item_id, open_flags, reporters, categories, first_reported_at, last_reported_at')
    .order('last_reported_at', { ascending: false })
    .limit(100);
  const queue = (queueData ?? []) as QueueRow[];
  const ids = queue.map((q) => q.item_id);

  const [flagsRes, previews, holdsRes] = await Promise.all([
    ids.length
      ? supabase
          .from('flags')
          .select('item_type, item_id, reason, category, created_at, reporter:users!flags_user_id_fkey(name, handle)')
          .eq('status', 'open')
          .in('item_id', ids)
          .order('created_at', { ascending: false })
          .limit(500)
      : Promise.resolve({ data: [] }),
    loadPreviews(supabase, queue.map((q) => ({ type: q.item_type, id: q.item_id }))),
    ids.length
      ? supabase.from('moderation_log').select('item_type, item_id').eq('action', 'auto_hold').in('item_id', ids)
      : Promise.resolve({ data: [] }),
  ]);
  const flags = (flagsRes.data ?? []) as unknown as FlagRow[];
  const held = new Set(((holdsRes.data ?? []) as { item_type: string; item_id: string }[]).map((h) => `${h.item_type}:${h.item_id}`));

  // Auto-held first, then by recency.
  const sorted = [...queue].sort((a, b) => {
    const ha = held.has(`${a.item_type}:${a.item_id}`) ? 1 : 0;
    const hb = held.has(`${b.item_type}:${b.item_id}`) ? 1 : 0;
    return hb - ha || b.last_reported_at.localeCompare(a.last_reported_at);
  });

  return (
    <div className="py-8">
      <PageHead title="Reports">
        {queue.length} {queue.length === 1 ? 'item has' : 'items have'} open reports. Items held automatically after
        several reports come first. Everything here can be reversed.
      </PageHead>

      {sorted.length === 0 ? (
        <Empty>Inbox zero. Nothing to review.</Empty>
      ) : (
        <ul className="flex flex-col gap-4">
          {sorted.map((q) => {
            const key = `${q.item_type}:${q.item_id}`;
            const p = previews.get(key);
            const itemFlags = flags.filter((f) => f.item_type === q.item_type && f.item_id === q.item_id).slice(0, 5);
            const isHeld = held.has(key) || p?.hidden;
            return (
              <Card key={key}>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">
                    <Flag aria-hidden="true" className="size-3" />
                    {q.item_type}
                  </span>
                  {isHeld && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-800 dark:text-amber-300">
                      <ShieldAlert aria-hidden="true" className="size-3" />
                      Held for review
                    </span>
                  )}
                  <span className="rounded-full border border-border/70 px-2 py-0.5">
                    {q.open_flags} {q.open_flags === 1 ? 'report' : 'reports'} from {q.reporters} {q.reporters === 1 ? 'person' : 'people'}
                  </span>
                  {(q.categories ?? []).map((c) => (
                    <span key={c} className="rounded-full border border-border/70 px-2 py-0.5">{FLAG_CATEGORY_LABELS[c] ?? c}</span>
                  ))}
                  <span>last <When iso={q.last_reported_at} /></span>
                </div>

                <div className="mt-3 rounded-xl bg-muted/50 p-3 text-sm">
                  {p ? (
                    <>
                      <p className="font-medium">{p.title}{p.context ? <span className="font-normal text-muted-foreground"> · {p.context}</span> : null}</p>
                      {p.excerpt && <p className="mt-1 line-clamp-4 text-muted-foreground">{p.excerpt}</p>}
                      {p.hiddenReason && <p className="mt-1 text-xs text-muted-foreground">Hidden: {p.hiddenReason}</p>}
                      {p.href && <Link href={p.href} className="mt-2 inline-block text-xs text-primary hover:underline">Open in context</Link>}
                    </>
                  ) : (
                    <p className="text-muted-foreground">This item is not visible to you (or no longer exists).</p>
                  )}
                </div>

                <ul className="mt-3 space-y-1.5 text-sm">
                  {itemFlags.map((f, i) => (
                    <li key={i} className="border-l-2 border-destructive/40 pl-3">
                      {f.reason}
                      <span className="ml-2 text-xs text-muted-foreground">
                        {f.reporter?.name ?? f.reporter?.handle ?? 'Someone'}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 flex flex-wrap items-end gap-3">
                  {q.item_type !== 'user' && (
                    <form action={hideAndResolve} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="item_type" value={q.item_type} />
                      <input type="hidden" name="item_id" value={q.item_id} />
                      <label className="sr-only" htmlFor={`reason-${key}`}>Reason for hiding</label>
                      <input id={`reason-${key}`} name="reason" required minLength={3} maxLength={300} placeholder="Reason, shown to the author" className={`${fieldCls} w-56`} />
                      <button type="submit" className={btnDanger}><EyeOff aria-hidden="true" className="size-3.5" />Hide and close</button>
                    </form>
                  )}
                  {q.item_type !== 'user' && isHeld && (
                    <form action={async (fd) => { 'use server'; await moderateItem(fd); await resolveItemFlags(fd); }}>
                      <input type="hidden" name="item_type" value={q.item_type} />
                      <input type="hidden" name="item_id" value={q.item_id} />
                      <input type="hidden" name="hide" value="false" />
                      <input type="hidden" name="resolution" value="dismissed" />
                      <button type="submit" className={btnGhost}><Eye aria-hidden="true" className="size-3.5" />Restore and dismiss</button>
                    </form>
                  )}
                  {q.item_type === 'user' && p?.context && (
                    <Link href={`/admin/users?q=${encodeURIComponent(p.context.replace(/^@/, ''))}`} className={btnPrimary}>
                      Review member
                    </Link>
                  )}
                  <form action={resolveItemFlags}>
                    <input type="hidden" name="item_type" value={q.item_type} />
                    <input type="hidden" name="item_id" value={q.item_id} />
                    <input type="hidden" name="resolution" value="actioned" />
                    <button type="submit" className={q.item_type === 'user' ? btnGhost : btnPrimary}><Check aria-hidden="true" className="size-3.5" />Mark actioned</button>
                  </form>
                  <form action={resolveItemFlags}>
                    <input type="hidden" name="item_type" value={q.item_type} />
                    <input type="hidden" name="item_id" value={q.item_id} />
                    <input type="hidden" name="resolution" value="dismissed" />
                    <button type="submit" className={btnGhost}><X aria-hidden="true" className="size-3.5" />Dismiss</button>
                  </form>
                </div>
              </Card>
            );
          })}
        </ul>
      )}
    </div>
  );
}
