import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CheckCheck, Settings2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { markAllNotificationsRead, markNotificationRead, openNotification } from '@/lib/actions/notifications';
import { groupLabel, KIND_META, notificationSentence, type NotificationRow } from '@/lib/people/notifications';
import StatusBanner from '@/components/people/status-banner';
import KindIcon from '@/components/notifications/kind-icon';
import PrefsForm from '@/components/notifications/prefs-form';
import { Container, PageShell } from '@/components/ui/layout';
import { PageHeader } from '@/components/ui/page-header';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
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

  const onlyUnread = sp.unread === '1';

  return (
    <PageShell>
      <Container size="reading">
        <PageHeader
          eyebrow="Your bell"
          title="Notifications"
          description={unread === 0 ? 'All quiet. Replies, offers and good news will land here.' : `${unread} ${unread === 1 ? 'thing is' : 'things are'} waiting for you.`}
          actions={
            <>
              <Link href={onlyUnread ? '/me/notifications' : '/me/notifications?unread=1'} className={buttonVariants({ variant: 'outline' })}>
                {onlyUnread ? 'Show all' : 'Only unread'}
              </Link>
              {unread > 0 && (
                <form action={markAllNotificationsRead}>
                  <Button type="submit" variant="secondary" leadingIcon={<CheckCheck />}>Mark all read</Button>
                </form>
              )}
            </>
          }
        />

        <StatusBanner saved={sp.saved} error={sp.error} />

        {page.length === 0 ? (
          <EmptyState
            art="threads"
            title={onlyUnread ? 'Nothing unread' : 'All quiet'}
            description={onlyUnread ? 'You have read everything. Nicely done.' : 'When someone replies, offers help or endorses you, it will show up here.'}
            action={<Link href="/" className={buttonVariants({ variant: 'outline' })}>Browse ideas</Link>}
          />
        ) : (
          <div className="grid gap-9">
            {(['Today', 'This week', 'Earlier'] as const).filter((l) => groups.has(l)).map((label) => [label, groups.get(label)!] as const).map(([label, items]) => (
              <section key={label} aria-labelledby={`g-${label}`}>
                <h2 id={`g-${label}`} className="t-h4 mb-3 flex items-center gap-3 text-ink-2">
                  {label}
                  <span aria-hidden className="h-px flex-1 border-t border-dashed border-input" />
                  <span className="t-caption t-num">{items.length}</span>
                </h2>
                <ul className="grid gap-2 stagger">
                  {items.map((n) => {
                    const disc = typeof n.data?.discipline_id === 'number' ? disciplines.get(n.data.discipline_id as number) : null;
                    const s = notificationSentence(n, { disciplineLabel: disc });
                    const isUnread = !n.read_at;
                    return (
                      <li
                        key={n.id}
                        className={cn(
                          'relative flex items-start gap-3.5 rounded-xl border p-3.5 pr-4 text-sm transition-colors',
                          isUnread ? 'border-primary/30 bg-primary-soft/45 shadow-xs before:absolute before:inset-y-3 before:left-0 before:w-1 before:rounded-full before:bg-primary' : 'border-border bg-card',
                          s.tone === 'notice' && 'border-warning/40'
                        )}
                      >
                        <KindIcon type={n.type} />
                        <div className="min-w-0 flex-1">
                          <form action={openNotification}>
                            <input type="hidden" name="id" value={n.id} />
                            <input type="hidden" name="href" value={s.href} />
                            <button type="submit" className={cn('text-left leading-snug hover:text-primary focus-visible:outline-none focus-visible:underline', isUnread ? 'font-semibold' : 'font-medium')}>
                              {isUnread && <span className="sr-only">Unread: </span>}
                              {s.text}
                            </button>
                          </form>
                          <p className="t-caption mt-1">
                            <KindLabel type={n.type} /> <span aria-hidden>{'\u00b7'}</span> <time dateTime={n.updated_at ?? n.created_at}>{ago(n.updated_at ?? n.created_at)}</time>
                          </p>
                        </div>
                        {isUnread && (
                          <form action={markNotificationRead}>
                            <input type="hidden" name="id" value={n.id} />
                            <button type="submit" className="whitespace-nowrap rounded-md px-1.5 py-1 text-xs font-medium text-ink-2 hover:bg-sunken hover:text-foreground">Mark read</button>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}

        {nextBefore && (
          <p className="mt-8 text-right">
            <Link href={`/me/notifications?${new URLSearchParams({ ...(onlyUnread && { unread: '1' }), before: String(nextBefore) })}`} className={buttonVariants({ variant: 'outline' })}>Older notifications</Link>
          </p>
        )}

        <section id="preferences" aria-labelledby="prefs-h" className="mt-14 scroll-mt-24 rounded-xl border border-border bg-card p-5 shadow-xs sm:p-7">
          <h2 id="prefs-h" className="t-h3 flex items-center gap-2"><Settings2 aria-hidden className="size-5 text-primary" />Preferences</h2>
          <p className="t-small mb-5 mt-1 max-w-[62ch] text-ink-2">
            Choose what lands in your bell, and what goes into your weekly digest. Email is not sent yet; we are saving your choices for when it is.
          </p>
          <PrefsForm prefs={prefs} weekly={meRes.data?.email_digest === 'weekly'} />
        </section>
      </Container>
    </PageShell>
  );
}

function KindLabel({ type }: { type: string }) {
  return <>{(KIND_META as Record<string, { label: string }>)[type]?.label ?? 'Update'}</>;
}
