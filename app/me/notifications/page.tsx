import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { markAllNotificationsRead, markNotificationRead, openNotification, saveNotificationPrefs } from '@/lib/actions/notifications';
import {
  ALWAYS_ON, groupLabel, KIND_META, notificationSentence, NOTIFICATION_KINDS, type NotificationRow,
} from '@/lib/people/notifications';
import StatusBanner from '@/components/people/status-banner';
import { ghostBtn, primaryBtn } from '@/components/people/form-bits';
import { cn } from 'cn';

export const metadata: Metadata = { title: 'Notifications — build4good', robots: { index: false } };

const PAGE = 40;

function ago(iso: string): string {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en', { dateStyle: 'medium', timeZone: 'UTC' });
}

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ before?: string; saved?: string; error?: string; unread?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/me/notifications');

  const before = Number(sp.before);
  let q = supabase
    .from('notifications')
    .select(
      'id, type, count, read_at, created_at, updated_at, data, thread_id, need_id, actor:users!notifications_actor_id_fkey(name, handle), project:projects(slug, title)'
    )
    .eq('user_id', user.id)
    .order('id', { ascending: false })
    .limit(PAGE + 1);
  if (sp.unread === '1') q = q.is('read_at', null);
  if (Number.isInteger(before) && before > 0) q = q.lt('id', before);

  const [listRes, prefRes, discRes, meRes, unreadRes] = await Promise.all([
    q,
    supabase.from('notification_prefs').select('type, in_app, email').eq('user_id', user.id),
    supabase.from('disciplines').select('id, label'),
    supabase.from('users').select('email_digest').eq('id', user.id).maybeSingle(),
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).is('read_at', null),
  ]);
  const rows = (listRes.data ?? []) as unknown as NotificationRow[];
  const page = rows.slice(0, PAGE);
  const nextBefore = rows.length > PAGE ? page[page.length - 1].id : null;
  const disciplines = new Map(((discRes.data ?? []) as { id: number; label: string }[]).map((d) => [d.id, d.label]));
  const prefs = new Map(((prefRes.data ?? []) as { type: string; in_app: boolean; email: boolean }[]).map((p) => [p.type, p]));
  const unread = unreadRes.count ?? 0;

  const groups = new Map<string, NotificationRow[]>();
  for (const n of page) {
    const g = groupLabel(n.updated_at ?? n.created_at);
    groups.set(g, [...(groups.get(g) ?? []), n]);
  }

  return (
    <main className="mx-auto max-w-3xl px-6 pt-10 pb-24">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">{unread === 0 ? 'All quiet.' : `${unread} unread`}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={sp.unread === '1' ? '/me/notifications' : '/me/notifications?unread=1'} className={ghostBtn}>
            {sp.unread === '1' ? 'Show all' : 'Only unread'}
          </Link>
          {unread > 0 && (
            <form action={markAllNotificationsRead}>
              <button type="submit" className={ghostBtn}><CheckCheck aria-hidden="true" className="size-4" />Mark all read</button>
            </form>
          )}
        </div>
      </header>

      <div className="mt-6"><StatusBanner saved={sp.saved} error={sp.error} /></div>

      {page.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/70 p-10 text-center">
          <Bell aria-hidden="true" className="mx-auto size-8 text-primary" />
          <p className="mt-3 font-medium">All quiet.</p>
          <p className="mt-1 text-sm text-muted-foreground">Replies, offers and good news will show up here.</p>
        </div>
      ) : (
        [...groups].map(([label, items]) => (
          <section key={label} aria-label={label} className="mb-8">
            <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</h2>
            <ul className="flex flex-col gap-2">
              {items.map((n) => {
                const disc = typeof n.data?.discipline_id === 'number' ? disciplines.get(n.data.discipline_id as number) : null;
                const s = notificationSentence(n, { disciplineLabel: disc });
                const isUnread = !n.read_at;
                return (
                  <li
                    key={n.id}
                    className={cn(
                      'flex items-start gap-3 rounded-xl border p-4 text-sm',
                      isUnread ? 'border-primary/30 bg-primary/5' : 'border-border/70 bg-card/50',
                      s.tone === 'notice' && 'border-amber-500/40'
                    )}
                  >
                    <span aria-hidden="true" className={cn('mt-1.5 size-2 shrink-0 rounded-full', isUnread ? 'bg-primary' : 'bg-transparent')} />
                    <div className="min-w-0 flex-1">
                      <form action={openNotification}>
                        <input type="hidden" name="id" value={n.id} />
                        <input type="hidden" name="href" value={s.href} />
                        <button type="submit" className="text-left leading-snug hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">
                          {isUnread && <span className="sr-only">Unread: </span>}
                          {s.text}
                        </button>
                      </form>
                      <p className="mt-1 text-xs text-muted-foreground">
                        <KindLabel type={n.type} /> · <time dateTime={n.updated_at ?? n.created_at}>{ago(n.updated_at ?? n.created_at)}</time>
                      </p>
                    </div>
                    {isUnread && (
                      <form action={markNotificationRead}>
                        <input type="hidden" name="id" value={n.id} />
                        <button type="submit" className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Mark read</button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {nextBefore && (
        <p className="mb-10 text-right text-sm">
          <Link href={`/me/notifications?${new URLSearchParams({ ...(sp.unread === '1' && { unread: '1' }), before: String(nextBefore) })}`} className="text-primary hover:underline">Older notifications</Link>
        </p>
      )}

      <section id="preferences" aria-labelledby="prefs-h" className="mt-12 scroll-mt-24 rounded-2xl border border-border/70 bg-card/50 p-5 sm:p-6">
        <h2 id="prefs-h" className="font-heading text-lg font-semibold">Preferences</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose what lands in your bell, and what goes into your weekly digest. Email is not sent yet; we are saving your choices for when it is.
        </p>
        <form action={saveNotificationPrefs} className="mt-5">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="pb-2 font-medium">Kind</th>
                <th scope="col" className="w-20 pb-2 text-center font-medium">In app</th>
                <th scope="col" className="w-24 pb-2 text-center font-medium">Weekly digest</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {NOTIFICATION_KINDS.map((k) => {
                const p = prefs.get(k);
                const locked = ALWAYS_ON.includes(k);
                return (
                  <tr key={k}>
                    <th scope="row" className="py-3 pr-3 text-left font-normal">
                      <span className="font-medium">{KIND_META[k].label}</span>
                      <span className="block text-xs text-muted-foreground">{KIND_META[k].description}</span>
                    </th>
                    <td className="text-center">
                      <input type="checkbox" name={`inapp_${k}`} defaultChecked={locked ? true : (p?.in_app ?? true)} disabled={locked} aria-label={`${KIND_META[k].label} in app`} className="size-4" />
                    </td>
                    <td className="text-center">
                      <input type="checkbox" name={`digest_${k}`} defaultChecked={p?.email ?? false} aria-label={`${KIND_META[k].label} in weekly digest`} className="size-4" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <label className="mt-5 flex items-start gap-3 rounded-xl border border-border/70 p-3 text-sm">
            <input type="checkbox" name="email_digest" value="weekly" defaultChecked={meRes.data?.email_digest === 'weekly'} className="mt-0.5 size-4" />
            <span>
              <span className="font-medium">Send me the weekly digest</span>
              <span className="block text-xs text-muted-foreground">At most once a week, skipped when there is nothing for you.</span>
            </span>
          </label>
          <div className="mt-5"><button type="submit" className={primaryBtn}>Save preferences</button></div>
        </form>
      </section>
    </main>
  );
}

function KindLabel({ type }: { type: string }) {
  return <>{(KIND_META as Record<string, { label: string }>)[type]?.label ?? 'Update'}</>;
}
