import type { Metadata } from 'next';
import Link from 'next/link';
import { Check, EyeOff, Eye, ExternalLink, Flag, ShieldAlert, X } from 'lucide-react';
import { moderateItem, resolveItemFlags } from '@/lib/actions/moderation';
import { hideAndResolve } from '@/components/admin/actions';
import { FLAG_CATEGORY_LABELS } from '@/lib/people/moderation';
import { loadPreviews } from '@/lib/people/admin-data';
import { btnDanger, btnGhost, btnPrimary, Card, Empty, fieldCls, PageHead, TypePill, When } from '@/components/admin/ui';
import ConfirmSubmit from '@/components/admin/confirm-submit';
import { Avatar } from '@/components/brand/avatar';
import { Chip } from '@/components/ui/chip';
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
    <div>
      <PageHead title="Reports" count={queue.length}>
        {queue.length === 0
          ? 'Reported ideas, replies and members land here.'
          : 'Items held automatically after several reports come first. Everything here can be reversed.'}
      </PageHead>

      {sorted.length === 0 ? (
        <Empty>Nothing to review right now. New reports from members will appear here.</Empty>
      ) : (
        <ul className="stagger grid gap-4">
          {sorted.map((q) => {
            const key = `${q.item_type}:${q.item_id}`;
            const p = previews.get(key);
            const itemFlags = flags.filter((f) => f.item_type === q.item_type && f.item_id === q.item_id).slice(0, 5);
            const isHeld = held.has(key) || p?.hidden;
            return (
              <Card key={key} className={isHeld ? 'border-warning/40' : undefined}>
                <div className="flex flex-wrap items-center gap-2">
                  <TypePill type={q.item_type} />
                  {isHeld && (
                    <Chip tone="warning" icon={<ShieldAlert aria-hidden />}>
                      Held for review
                    </Chip>
                  )}
                  <Chip tone="danger" icon={<Flag aria-hidden />}>
                    <span className="t-num">{q.open_flags}</span> {q.open_flags === 1 ? 'report' : 'reports'} from{' '}
                    <span className="t-num">{q.reporters}</span> {q.reporters === 1 ? 'person' : 'people'}
                  </Chip>
                  {(q.categories ?? []).map((c) => (
                    <Chip key={c}>{FLAG_CATEGORY_LABELS[c] ?? c}</Chip>
                  ))}
                  <span className="t-caption ml-auto text-ink-3">
                    Last report <When iso={q.last_reported_at} />
                  </span>
                </div>

                <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
                  <div className="rounded-lg border-l-[3px] border-l-primary/50 bg-sunken p-3.5 text-sm">
                    {p ? (
                      <>
                        <p className="font-semibold">{p.title}</p>
                        {p.context && <p className="t-caption text-ink-3">in {p.context}</p>}
                        {p.excerpt && <p className="mt-2 line-clamp-5 leading-relaxed text-ink-2">{p.excerpt}</p>}
                        {p.hiddenReason && <p className="t-caption mt-2 text-ink-3">Hidden: {p.hiddenReason}</p>}
                        {p.href && (
                          <Link href={p.href} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                            Open in context <ExternalLink aria-hidden className="size-3" />
                          </Link>
                        )}
                      </>
                    ) : (
                      <p className="text-ink-2">This item is not visible to you, or no longer exists.</p>
                    )}
                  </div>

                  <div className="grid content-start gap-2.5">
                    <p className="t-caption font-semibold text-ink-2">What reporters said</p>
                    <ul className="grid gap-2.5">
                      {itemFlags.map((f, i) => {
                        const who = f.reporter?.name ?? f.reporter?.handle ?? 'Someone';
                        return (
                          <li key={i} className="flex gap-2.5 text-sm">
                            <Avatar seed={f.reporter?.handle ?? who} name={who} size={24} className="mt-0.5" />
                            <div className="min-w-0">
                              <p className="leading-snug">{f.reason}</p>
                              <p className="t-caption text-ink-3">{who}</p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-3 border-t border-dashed border-input pt-4">
                  {q.item_type !== 'user' && (
                    <form action={hideAndResolve} className="flex min-w-0 flex-1 basis-72 flex-wrap items-center gap-2">
                      <input type="hidden" name="item_type" value={q.item_type} />
                      <input type="hidden" name="item_id" value={q.item_id} />
                      <label className="sr-only" htmlFor={`reason-${key}`}>Reason for hiding</label>
                      <input id={`reason-${key}`} name="reason" required minLength={3} maxLength={300} placeholder="Reason, shown to the author" className={`${fieldCls} min-w-48 flex-1`} />
                      <ConfirmSubmit
                        triggerClassName={btnDanger}
                        label="Hide and close"
                        icon={<EyeOff aria-hidden />}
                        title="Hide this item?"
                        description="It disappears for everyone except staff, the author sees your reason, and all open reports on it are closed as actioned. You can restore it later from Hidden."
                        confirmLabel="Hide it"
                      />
                    </form>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    {q.item_type !== 'user' && isHeld && (
                      <form action={async (fd) => { 'use server'; await moderateItem(fd); await resolveItemFlags(fd); }}>
                        <input type="hidden" name="item_type" value={q.item_type} />
                        <input type="hidden" name="item_id" value={q.item_id} />
                        <input type="hidden" name="hide" value="false" />
                        <input type="hidden" name="resolution" value="dismissed" />
                        <button type="submit" className={btnGhost}><Eye aria-hidden />Restore and dismiss</button>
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
                      <button type="submit" className={btnGhost}><Check aria-hidden />Mark actioned</button>
                    </form>
                    <form action={resolveItemFlags}>
                      <input type="hidden" name="item_type" value={q.item_type} />
                      <input type="hidden" name="item_id" value={q.item_id} />
                      <input type="hidden" name="resolution" value="dismissed" />
                      <button type="submit" className={btnGhost}><X aria-hidden />Dismiss</button>
                    </form>
                  </div>
                </div>
              </Card>
            );
          })}
        </ul>
      )}
    </div>
  );
}
