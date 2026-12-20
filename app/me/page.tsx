import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Bell, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { STATUS_LABELS, type ProjectStatus } from '@/lib/constants';
import { ideaHref, needHref, threadHref } from '@/lib/people/links';
import { profileCompleteness } from '@/lib/people/profile';
import { listJoin } from '@/lib/people/match';
import { primaryBtn } from '@/components/people/form-bits';

export const metadata: Metadata = {
  title: 'My dashboard — build4good',
  robots: { index: false },
};

type Proj = { slug: string; title: string; status?: string } | null;
const row = 'flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/50 p-4 text-sm';

function Section({ id, title, count, children }: { id: string; title: string; count?: number; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="mb-3 font-heading text-lg font-semibold">
        {title}
        {count !== undefined && <span className="ml-1.5 text-sm font-normal text-muted-foreground">({count})</span>}
      </h2>
      {children}
    </section>
  );
}

export default async function MePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/me');

  const profileRes = await supabase
    .from('users')
    .select('name, handle, headline, bio, location, links, availability_hours_week, onboarding_completed_at')
    .eq('id', user.id)
    .maybeSingle();
  const profile = profileRes.data;
  // First visit after signing in: three quick questions (skippable) instead of an empty dashboard.
  if (profile && !profile.onboarding_completed_at) redirect('/welcome');

  const [skillCount, ideasRes, followsRes, bookmarksRes, offersRes, needsRes, tagsRes, skillReqRes, upvotesRes, unreadRes, matchRes, interestRes] =
    await Promise.all([
      supabase.from('member_skills').select('skill_id', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase.from('projects').select('slug, title, status, upvote_count').eq('proposer_id', user.id).order('created_at', { ascending: false }),
      supabase.from('project_follows').select('project:projects(slug, title, status)').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
      supabase.from('bookmarks').select('item_type, item_id').eq('user_id', user.id).order('created_at', { ascending: false }).limit(40),
      supabase
        .from('offers')
        .select('id, status, created_at, need:project_needs(id, title), project:projects(slug, title)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(40),
      supabase
        .from('project_needs')
        .select('id, title, status, project:projects(slug, title)')
        .eq('created_by', user.id)
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(20),
      supabase.from('tag_requests').select('id, label').eq('user_id', user.id).eq('status', 'pending'),
      supabase.from('skill_requests').select('id, label').eq('user_id', user.id).eq('status', 'pending'),
      supabase.from('upvotes').select('project:projects(slug, title, status)').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
      supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).is('read_at', null),
      supabase.rpc('match_needs_for_user', { p_limit: 5 }),
      supabase.from('users').select('interests').eq('id', user.id).maybeSingle(),
    ]);

  const ideas = (ideasRes.data ?? []) as { slug: string; title: string; status: string; upvote_count: number }[];
  const follows = ((followsRes.data ?? []) as unknown as { project: Proj }[]).filter((f) => f.project);
  const offers = (offersRes.data ?? []) as unknown as { id: string; status: string; need: { id: string; title: string } | null; project: Proj }[];
  const taken = offers.filter((o) => o.status === 'accepted');
  const pending = offers.filter((o) => o.status === 'pending');
  const openNeeds = (needsRes.data ?? []) as unknown as { id: string; title: string; project: Proj }[];
  const tagReqs = (tagsRes.data ?? []) as { id: string; label: string }[];
  const skillReqs = (skillReqRes.data ?? []) as { id: string; label: string }[];
  const upvotes = ((upvotesRes.data ?? []) as unknown as { project: Proj }[]).filter((u) => u.project);
  const matches = (matchRes.data ?? []) as { need_id: string; project_slug: string; title: string; matched_skills: string[] | null }[];
  const interests = ((interestRes.data as { interests?: string[] } | null)?.interests ?? []) as string[];
  const unread = unreadRes.count ?? 0;

  // bookmarks are polymorphic: resolve the three kinds that have a landing page
  const marks = (bookmarksRes.data ?? []) as { item_type: string; item_id: string }[];
  const idsOf = (t: string) => marks.filter((m) => m.item_type === t).map((m) => m.item_id);
  const [bmProjects, bmThreads, bmNeeds] = await Promise.all([
    idsOf('project').length ? supabase.from('projects').select('id, slug, title').in('id', idsOf('project')) : Promise.resolve({ data: [] }),
    idsOf('thread').length ? supabase.from('threads').select('id, title, project:projects(slug)').in('id', idsOf('thread')) : Promise.resolve({ data: [] }),
    idsOf('need').length ? supabase.from('project_needs').select('id, title, project:projects(slug)').in('id', idsOf('need')) : Promise.resolve({ data: [] }),
  ]);
  const bookmarks = [
    ...((bmProjects.data ?? []) as { id: string; slug: string; title: string }[]).map((p) => ({ key: p.id, title: p.title, href: ideaHref(p.slug), kind: 'Idea' })),
    ...((bmThreads.data ?? []) as unknown as { id: string; title: string; project: { slug: string } | null }[]).map((t) => ({ key: t.id, title: t.title, href: threadHref(t.project?.slug, t.id), kind: 'Thread' })),
    ...((bmNeeds.data ?? []) as unknown as { id: string; title: string; project: { slug: string } | null }[]).map((n) => ({ key: n.id, title: n.title, href: needHref(n.project?.slug, n.id), kind: 'Need' })),
  ];

  const completeness = profileCompleteness({ ...(profile ?? {}), interests, skillCount: skillCount.count ?? 0 });
  const open = tagReqs.length + skillReqs.length + pending.length + openNeeds.length;

  return (
    <main className="mx-auto max-w-3xl px-6 pt-10 pb-24">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{profile?.name ? `Hi, ${profile.name}` : 'My dashboard'}</h1>
          <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
            {profile?.handle && <Link href={`/u/${profile.handle}`} className="text-primary hover:underline">View public profile</Link>}
            <Link href="/settings" className="text-primary hover:underline">Settings</Link>
          </p>
        </div>
        <Link href="/projects/new" className={primaryBtn}><Plus aria-hidden="true" className="size-4" />Post an idea</Link>
      </header>

      {unread > 0 && (
        <Link href="/me/notifications" className="mt-6 flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm hover:border-primary/60">
          <Bell aria-hidden="true" className="size-4 text-primary" />
          You have {unread} unread {unread === 1 ? 'notification' : 'notifications'}.
        </Link>
      )}

      {completeness.percent < 100 && (
        <div className="mt-6 rounded-xl border border-border/70 bg-card/50 p-4 text-sm">
          <p className="font-medium">Your profile is {completeness.percent}% complete</p>
          <p className="mt-1 text-muted-foreground">
            Next: {completeness.missing[0]?.toLowerCase()}. <Link href="/settings" className="text-primary hover:underline">Open settings</Link>
          </p>
        </div>
      )}

      <Section id="for-you" title="Needs that fit you" count={matches.length}>
        {matches.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing matches right now. Add skills in <Link href="/settings#skills" className="text-primary hover:underline">settings</Link>, or{' '}
            <Link href="/needs" className="text-primary hover:underline">browse all needs</Link>.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {matches.map((m) => (
              <li key={m.need_id} className={row}>
                <div className="min-w-0">
                  <Link href={needHref(m.project_slug, m.need_id)} className="font-medium hover:text-primary">{m.title}</Link>
                  {m.matched_skills && m.matched_skills.length > 0 && (
                    <p className="text-xs text-muted-foreground">Because you have {listJoin(m.matched_skills.slice(0, 3))}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="my-ideas" title="Ideas I posted" count={ideas.length}>
        {ideas.length === 0 ? (
          <p className="text-sm text-muted-foreground">You have not posted an idea yet. <Link href="/projects/new" className="text-primary hover:underline">Post one</Link>.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {ideas.map((p) => (
              <li key={p.slug} className={row}>
                <Link href={ideaHref(p.slug)} className="font-medium hover:text-primary">{p.title}</Link>
                <span className="shrink-0 text-xs text-muted-foreground">{STATUS_LABELS[p.status as ProjectStatus] ?? p.status} · {p.upvote_count} upvotes</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="taken" title="Needs I took on" count={taken.length}>
        {taken.length === 0 ? (
          <p className="text-sm text-muted-foreground">No accepted offers yet. Offers you make on a need appear below once decided.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {taken.map((o) => (
              <li key={o.id} className={row}>
                <Link href={needHref(o.project?.slug, o.need?.id)} className="font-medium hover:text-primary">{o.need?.title ?? 'A need'}</Link>
                <span className="shrink-0 text-xs text-muted-foreground">{o.project?.title}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="offers" title="Offers I made" count={offers.length}>
        {offers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet. Find a small need and say &ldquo;I can help&rdquo;.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {offers.map((o) => (
              <li key={o.id} className={row}>
                <Link href={needHref(o.project?.slug, o.need?.id)} className="font-medium hover:text-primary">{o.need?.title ?? 'A need'}</Link>
                <span className="shrink-0 text-xs capitalize text-muted-foreground">{o.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="requests" title="My open requests" count={open}>
        {open === 0 ? (
          <p className="text-sm text-muted-foreground">No open requests.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {pending.map((o) => <li key={o.id} className={row}><span>Offer waiting: {o.need?.title}</span><span className="text-xs text-muted-foreground">pending</span></li>)}
            {openNeeds.map((n) => <li key={n.id} className={row}><Link href={needHref(n.project?.slug, n.id)} className="hover:text-primary">Open need: {n.title}</Link></li>)}
            {tagReqs.map((t) => <li key={t.id} className={row}><span>Tag suggestion: {t.label}</span><span className="text-xs text-muted-foreground">in review</span></li>)}
            {skillReqs.map((s) => <li key={s.id} className={row}><span>Skill suggestion: {s.label}</span><span className="text-xs text-muted-foreground">in review</span></li>)}
          </ul>
        )}
      </Section>

      <Section id="following" title="Ideas I follow" count={follows.length}>
        {follows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Follow an idea to hear about new replies and updates.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {follows.map((f) => (
              <li key={f.project!.slug} className={row}>
                <Link href={ideaHref(f.project!.slug)} className="font-medium hover:text-primary">{f.project!.title}</Link>
                <span className="shrink-0 text-xs text-muted-foreground">{STATUS_LABELS[f.project!.status as ProjectStatus] ?? f.project!.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="bookmarks" title="Bookmarks" count={bookmarks.length}>
        {bookmarks.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing saved yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {bookmarks.map((b) => (
              <li key={`${b.kind}-${b.key}`} className={row}>
                <Link href={b.href} className="font-medium hover:text-primary">{b.title}</Link>
                <span className="shrink-0 text-xs text-muted-foreground">{b.kind}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="upvotes" title="Ideas I upvoted" count={upvotes.length}>
        {upvotes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet. <Link href="/" className="text-primary hover:underline">Browse ideas</Link>.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {upvotes.map((u) => (
              <li key={u.project!.slug} className={row}>
                <Link href={ideaHref(u.project!.slug)} className="font-medium hover:text-primary">{u.project!.title}</Link>
                <span className="shrink-0 text-xs text-muted-foreground">{STATUS_LABELS[u.project!.status as ProjectStatus] ?? u.project!.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </main>
  );
}
