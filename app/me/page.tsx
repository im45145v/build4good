import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Bell, BookmarkCheck, Bookmark, HandHeart, Lightbulb, Plus, Sparkles, ThumbsUp, UserRoundCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { ideaHref, needHref, threadHref } from '@/lib/people/links';
import { profileCompleteness } from '@/lib/people/profile';
import { listJoin } from '@/lib/people/match';
import { Avatar } from '@/components/brand/avatar';
import { LensRing } from '@/components/brand/lens-motifs';
import { StatusPill } from '@/components/ui/chip';
import { Container, PageShell } from '@/components/ui/layout';
import { buttonVariants } from '@/components/ui/button';
import { Section as PageSection } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { loadIdeaLenses } from '@/lib/people/data';
import { cn } from 'cn';

export const metadata: Metadata = {
  title: 'My dashboard — build4good',
  robots: { index: false },
};

type Proj = { slug: string; title: string; status?: string } | null;
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-input px-4 py-5 text-sm text-ink-2">{children}</p>;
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
      supabase.from('projects').select('id, slug, title, status, upvote_count').eq('proposer_id', user.id).order('created_at', { ascending: false }),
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

  const ideas = (ideasRes.data ?? []) as { id: string; slug: string; title: string; status: string; upvote_count: number }[];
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

  const ideaLenses = await loadIdeaLenses(supabase, ideas.map((p) => p.id));
  const completeness = profileCompleteness({ ...(profile ?? {}), interests, skillCount: skillCount.count ?? 0 });
  const open = tagReqs.length + skillReqs.length + pending.length + openNeeds.length;

  const hello = profile?.name?.split(/\s+/)[0];

  // "what needs you": only things that are actually waiting
  const needs: { key: string; icon: React.ReactNode; title: string; body: string; href: string; cta: string }[] = [];
  if (unread > 0) needs.push({ key: 'unread', icon: <Bell />, title: `${unread} unread ${unread === 1 ? 'notification' : 'notifications'}`, body: 'Replies, offers and answers are waiting.', href: '/me/notifications', cta: 'Open your bell' });
  if (pending.length > 0) needs.push({ key: 'offers', icon: <HandHeart />, title: `${pending.length} ${pending.length === 1 ? 'offer' : 'offers'} awaiting an answer`, body: 'A maintainer will get back to you. Nothing to do yet.', href: '#offers', cta: 'See offers' });
  if (completeness.percent < 100) needs.push({ key: 'profile', icon: <UserRoundCheck />, title: `Your profile is ${completeness.percent}% complete`, body: `Next: ${completeness.missing[0]?.toLowerCase()}.`, href: '/settings', cta: 'Open settings' });
  if (openNeeds.length > 0) needs.push({ key: 'open', icon: <Lightbulb />, title: `${openNeeds.length} open ${openNeeds.length === 1 ? 'need' : 'needs'} you asked for`, body: 'Still looking for someone to pick them up.', href: '#requests', cta: 'See requests' });

  const tiles = [
    { label: 'Ideas posted', value: ideas.length, href: '#my-ideas', icon: <Lightbulb /> },
    { label: 'Needs taken on', value: taken.length, href: '#taken', icon: <HandHeart /> },
    { label: 'Ideas followed', value: follows.length, href: '#following', icon: <Bookmark /> },
    { label: 'Unread', value: unread, href: '/me/notifications', icon: <Bell /> },
  ];

  const row = 'lift relative flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm focus-within:ring-3 focus-within:ring-ring/35';
  const stretch = "after:absolute after:inset-0 after:content-[''] focus-visible:outline-none";
  const link = 'font-semibold text-primary hover:underline';

  return (
    <PageShell>
      <Container>
        <header className="mb-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-5 border-b border-dashed border-input pb-8">
          <div className="flex items-center gap-4">
            <Avatar seed={user.id} name={profile?.name ?? profile?.handle ?? 'You'} size={64} />
            <div>
              <h1 className="t-h1">{hello ? `Hi, ${hello}` : 'My dashboard'}</h1>
              <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
                {profile?.handle && <Link href={`/u/${profile.handle}`} className={link}>View public profile</Link>}
                <Link href="/settings" className={link}>Settings</Link>
                <Link href="/me/invitations" className={link}>Invitations</Link>
              </p>
            </div>
          </div>
          <Link href="/projects/new" className={buttonVariants({ size: 'lg' })}><Plus aria-hidden />Post an idea</Link>
        </header>

        <ul className="stagger mb-12 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Your numbers">
          {tiles.map((t) => (
            <li key={t.label} className="lift relative rounded-xl border border-border bg-card p-4 shadow-xs focus-within:ring-3 focus-within:ring-ring/35">
              <p className="flex items-center gap-1.5 text-sm text-ink-2 [&_svg]:size-4">{t.icon}<Link href={t.href} className={stretch}>{t.label}</Link></p>
              <p className="t-num mt-1 font-display text-4xl font-semibold leading-none" style={{ fontVariationSettings: '"SOFT" 60, "opsz" 72' }}>{t.value}</p>
            </li>
          ))}
        </ul>

        <section aria-labelledby="needs-you" className="mb-12 grid gap-4">
          <h2 id="needs-you" className="t-h2">What needs you</h2>
          {needs.length === 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success-soft p-4 text-sm text-success">
              <UserRoundCheck aria-hidden className="size-5 shrink-0" />
              <span><span className="font-semibold">You are all caught up.</span> Nothing is waiting on you right now.</span>
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {needs.map((n, i) => (
                <li key={n.key} className={cn('relative grid gap-2 rounded-xl border p-4 shadow-xs lift focus-within:ring-3 focus-within:ring-ring/35', i === 0 ? 'border-border bg-raised before:absolute before:inset-y-0 before:left-0 before:w-1 before:rounded-l-xl before:bg-marker' : 'border-border bg-card')}>
                  <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground [&_svg]:size-4.5">{n.icon}</span>
                  <p className="font-semibold leading-snug">{n.title}</p>
                  <p className="text-[0.8125rem] leading-snug text-ink-2">{n.body}</p>
                  <Link href={n.href} className={cn(link, 'mt-1 inline-flex items-center gap-1 text-sm', stretch)}>{n.cta}<ArrowRight aria-hidden className="size-3.5" /></Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
          <div className="grid min-w-0 content-start gap-12">
            <PageSection className="grid-cols-[minmax(0,1fr)]" id="for-you" title="Needs that fit you" description="Small asks that match your skills and your time.">
              {matches.length === 0 ? (
                <EmptyState compact art="needs" title="Nothing matches right now" description={<>Add skills in <Link href="/settings#skills" className={link}>settings</Link>, or <Link href="/needs" className={link}>browse all needs</Link>.</>} />
              ) : (
                <ul className="grid gap-3">
                  {matches.map((m, i) => (
                    <li key={m.need_id} className={cn('lift relative flex items-center gap-4 rounded-xl border bg-card p-4 shadow-xs focus-within:ring-3 focus-within:ring-ring/35', i === 0 ? 'border-border bg-raised before:absolute before:inset-y-0 before:left-0 before:w-1 before:rounded-l-xl before:bg-marker' : 'border-border')}>
                      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-marker-soft text-marker-soft-foreground"><Sparkles className="size-5" /></span>
                      <div className="min-w-0 flex-1">
                        <Link href={needHref(m.project_slug, m.need_id)} className={cn('font-heading text-base font-semibold leading-snug', stretch)}>{m.title}</Link>
                        {m.matched_skills && m.matched_skills.length > 0 && <p className="t-caption mt-0.5">Because you have {listJoin(m.matched_skills.slice(0, 3))}</p>}
                      </div>
                      <ArrowRight aria-hidden className="size-4 shrink-0 text-ink-3" />
                    </li>
                  ))}
                </ul>
              )}
            </PageSection>

            <PageSection className="grid-cols-[minmax(0,1fr)]" id="my-ideas" title="Ideas I posted">
              {ideas.length === 0 ? (
                <EmptyState compact art="threads" title="You have not posted an idea yet" description="A small, rough idea is enough. Other lenses will help it grow." action={<Link href="/projects/new" className={buttonVariants()}>Post one</Link>} />
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {ideas.map((p) => (
                    <li key={p.slug} className="lift relative flex items-center gap-3.5 rounded-xl border border-border bg-card p-3.5 shadow-xs focus-within:ring-3 focus-within:ring-ring/35">
                      <LensRing slugs={ideaLenses.get(p.id) ?? []} size={46} />
                      <div className="min-w-0 flex-1">
                        <Link href={ideaHref(p.slug)} className={cn('block truncate font-semibold', stretch)}>{p.title}</Link>
                        <p className="mt-1 flex flex-wrap items-center gap-2"><StatusPill status={p.status} /><span className="t-caption t-num">{p.upvote_count} {p.upvote_count === 1 ? 'upvote' : 'upvotes'}</span></p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </PageSection>

            <PageSection className="grid-cols-[minmax(0,1fr)]" id="taken" title="Needs I took on">
              {taken.length === 0 ? (
                <Empty>No accepted offers yet. Offers you make on a need appear below once decided.</Empty>
              ) : (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  {taken.map((o) => (
                    <li key={o.id} className={row}>
                      <Link href={needHref(o.project?.slug, o.need?.id)} className={cn('font-semibold', stretch)}>{o.need?.title ?? 'A need'}</Link>
                      <span className="t-caption shrink-0">{o.project?.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </PageSection>
          </div>

          <div className="grid min-w-0 content-start gap-10">
            <PageSection className="grid-cols-[minmax(0,1fr)]" id="offers" level={3} title="Offers I made">
              {offers.length === 0 ? (
                <Empty>Nothing yet. Find a small need and say &ldquo;I can help&rdquo;.</Empty>
              ) : (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  {offers.map((o) => (
                    <li key={o.id} className={row}>
                      <Link href={needHref(o.project?.slug, o.need?.id)} className={cn('min-w-0 truncate font-medium', stretch)}>{o.need?.title ?? 'A need'}</Link>
                      <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold capitalize', o.status === 'accepted' ? 'bg-success-soft text-success' : 'bg-sunken text-ink-2')}>{o.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </PageSection>

            <PageSection className="grid-cols-[minmax(0,1fr)]" id="requests" level={3} title="My open requests">
              {open === 0 ? (
                <Empty>No open requests.</Empty>
              ) : (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  {pending.map((o) => <li key={o.id} className={row}><span>Offer waiting: {o.need?.title}</span><span className="t-caption">pending</span></li>)}
                  {openNeeds.map((n) => <li key={n.id} className={row}><Link href={needHref(n.project?.slug, n.id)} className={cn('truncate', stretch)}>Open need: {n.title}</Link></li>)}
                  {tagReqs.map((t) => <li key={t.id} className={row}><span>Tag suggestion: {t.label}</span><span className="t-caption">in review</span></li>)}
                  {skillReqs.map((sk) => <li key={sk.id} className={row}><span>Skill suggestion: {sk.label}</span><span className="t-caption">in review</span></li>)}
                </ul>
              )}
            </PageSection>
          </div>
        </div>

        <div className="mt-14 grid grid-cols-[minmax(0,1fr)] gap-10 border-t border-dashed border-input pt-10 md:grid-cols-3">
          <PageSection id="following" level={3} className="min-w-0 grid-cols-[minmax(0,1fr)] content-start" title={`Ideas I follow${follows.length ? ` (${follows.length})` : ''}`}>
            {follows.length === 0 ? (
              <Empty>Follow an idea to hear about new replies and updates.</Empty>
            ) : (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                {follows.slice(0, 8).map((f) => (
                  <li key={f.project!.slug} className={row}>
                    <Link href={ideaHref(f.project!.slug)} className={cn('min-w-0 truncate font-medium', stretch)}>{f.project!.title}</Link>
                    <StatusPill status={f.project!.status ?? 'idea'} />
                  </li>
                ))}
              </ul>
            )}
          </PageSection>

          <PageSection id="bookmarks" level={3} className="min-w-0 grid-cols-[minmax(0,1fr)] content-start" title={`Bookmarks${bookmarks.length ? ` (${bookmarks.length})` : ''}`}>
            {bookmarks.length === 0 ? (
              <Empty>Nothing saved yet. Use the bookmark on any idea, thread or need.</Empty>
            ) : (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                {bookmarks.slice(0, 8).map((b) => (
                  <li key={`${b.kind}-${b.key}`} className={row}>
                    <Link href={b.href} className={cn('flex min-w-0 items-center gap-2 font-medium', stretch)}><BookmarkCheck aria-hidden className="size-4 shrink-0 text-ink-3" /><span className="truncate">{b.title}</span></Link>
                    <span className="t-caption shrink-0">{b.kind}</span>
                  </li>
                ))}
              </ul>
            )}
          </PageSection>

          <PageSection id="upvotes" level={3} className="min-w-0 grid-cols-[minmax(0,1fr)] content-start" title={`Ideas I upvoted${upvotes.length ? ` (${upvotes.length})` : ''}`}>
            {upvotes.length === 0 ? (
              <Empty>Nothing yet. <Link href="/" className={link}>Browse ideas</Link>.</Empty>
            ) : (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                {upvotes.slice(0, 8).map((u) => (
                  <li key={u.project!.slug} className={row}>
                    <Link href={ideaHref(u.project!.slug)} className={cn('flex min-w-0 items-center gap-2 font-medium', stretch)}><ThumbsUp aria-hidden className="size-4 shrink-0 text-ink-3" /><span className="truncate">{u.project!.title}</span></Link>
                  </li>
                ))}
              </ul>
            )}
          </PageSection>
        </div>
      </Container>
    </PageShell>
  );
}
