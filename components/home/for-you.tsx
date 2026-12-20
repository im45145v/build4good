import Link from 'next/link';
import { ArrowRight, Clock, Compass, Hammer, Lightbulb, MessageSquarePlus, Plus, Search, UserRound } from 'lucide-react';
import { cn } from 'cn';
import ProjectCard from '@/components/project-card';
import HotThreads from '@/components/home/hot-threads';
import ImpactPulse from '@/components/home/impact-pulse';
import { Section } from '@/components/home/section';
import { Avatar } from '@/components/brand/avatar';
import { LensBadge } from '@/components/brand/lens-badge';
import { buttonVariants } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { relativeTime } from '@/components/project/time';
import { describeFeedEvent, pickFirstTenMinutes, rankIdeas, type FirstItem } from '@/lib/home/feed';
import type { loadForYou } from '@/lib/home/data';

const KIND: Record<FirstItem['kind'], { Icon: typeof Hammer; tone: string; label: string }> = {
  need: { Icon: Hammer, tone: 'bg-primary-soft text-primary-soft-foreground', label: 'A small ask' },
  thread: { Icon: MessageSquarePlus, tone: 'bg-marker-soft text-marker-soft-foreground', label: 'A conversation' },
  idea: { Icon: Lightbulb, tone: 'bg-success-soft text-success', label: 'An idea to follow' },
  profile: { Icon: UserRound, tone: 'bg-primary-soft text-primary-soft-foreground', label: 'Your profile' },
  'post-idea': { Icon: Plus, tone: 'bg-marker-soft text-marker-soft-foreground', label: 'Start something' },
  explore: { Icon: Compass, tone: 'bg-success-soft text-success', label: 'Look around' },
};

export default function ForYou({ data }: { data: Awaited<ReturnType<typeof loadForYou>> }) {
  const { userId, profile, disciplineSlugs, matches, openQuestions, candidates, followedIds, hotProjectIds, hot, feed, stats, coverage } = data;
  const ranked = rankIdeas(candidates, { matches, followedIds, hotProjectIds });
  const hasProfile = disciplineSlugs.length > 0 || Boolean(profile?.headline);
  const first = pickFirstTenMinutes({
    hasProfile,
    disciplineSlugs,
    hoursPerWeek: profile?.availability_hours_week ?? null,
    needs: matches,
    questions: openQuestions,
    ideas: ranked,
  });
  const name = profile?.name?.split(' ')[0];
  const top = ranked.slice(0, 11);
  const totalMinutes = first.reduce((n, i) => n + i.minutes, 0);
  const lensesOf = (id: string) => coverage.get(id) ?? [];

  return (
    <main className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[30rem] bg-blueprint opacity-40 mask-fade-b" />

      <section className="container-content pb-6 pt-10 sm:pt-14">
        <div className="reveal flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            <Avatar seed={userId} name={profile?.name ?? profile?.handle ?? 'You'} lens={disciplineSlugs[0]} size={72} className="hidden sm:inline-flex" />
            <Avatar seed={userId} name={profile?.name ?? profile?.handle ?? 'You'} lens={disciplineSlugs[0]} size={52} className="sm:hidden" />
            <div className="grid min-w-0 gap-2">
              <p className="t-eyebrow">
                <span aria-hidden className="size-1.5 rounded-full bg-marker ring-1 ring-marker-foreground/20" />
                For you
              </p>
              <h1 className="t-h1">{name ? `Welcome back, ${name}` : 'Welcome to the workshop'}</h1>
              {disciplineSlugs.length > 0 && (
                <p className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
                  Your lenses
                  {disciplineSlugs.slice(0, 4).map((s) => <LensBadge key={s} slug={s} />)}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/search" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
              <Search aria-hidden className="size-4" />
              Search
            </Link>
            <Link href="/projects/new" className={buttonVariants({ size: 'lg' })}>
              <Plus aria-hidden className="size-4" />
              Post an idea
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="first10-h" className="container-content py-4">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-1">
            <h2 id="first10-h" className="t-h2">Your first 10 minutes</h2>
            <p className="t-small text-ink-2">
              Three small things that match {hasProfile ? 'your skills and time' : 'what most people start with'}. Any one is a good start.
            </p>
          </div>
          <Chip tone="marker" icon={<Clock aria-hidden />} className="t-num">about {totalMinutes} min in total</Chip>
        </div>
        <ol className="grid gap-4 md:grid-cols-3 stagger">
          {first.map((item, i) => {
            const { Icon, tone, label } = KIND[item.kind];
            const lead = i === 0;
            return (
              <li
                key={`${item.kind}-${i}`}
                className={cn(
                  'group/first relative flex flex-col gap-3 overflow-hidden rounded-xl border p-5 transition-transform duration-200 hover:-translate-y-0.5',
                  lead ? 'border-border bg-raised shadow-md before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-marker' : 'border-border bg-card shadow-xs'
                )}
              >
                <span aria-hidden className="pointer-events-none absolute -right-2 -top-5 font-display text-[6.5rem] font-semibold leading-none text-foreground/[0.05] t-num">
                  {i + 1}
                </span>
                <div className="relative flex items-center justify-between gap-2">
                  <span className={cn('inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-xs font-semibold', tone)}>
                    <span className="flex size-6 items-center justify-center rounded-full bg-card/70"><Icon aria-hidden className="size-3.5" /></span>
                    {label}
                  </span>
                  <Chip icon={<Clock aria-hidden />} className="t-num">{item.minutes} min</Chip>
                </div>
                <h3 className="t-h3 relative !text-[1.2rem] leading-snug">{item.title}</h3>
                <p className="relative text-sm leading-relaxed text-ink-2">{item.detail}</p>
                <Link
                  href={item.href}
                  className={cn(buttonVariants({ variant: lead ? 'default' : 'outline' }), 'relative mt-auto w-fit')}
                >
                  {item.cta}
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      <Section id="ideas" kicker="Ranked for you" title="Ideas that fit" action={{ href: '/?view=all', label: 'Browse all ideas' }}>
        {top.length === 0 ? (
          <EmptyState
            art="threads"
            title="No ideas yet"
            description="Post the first one and ask for the angles you need."
            action={<Link href="/projects/new" className={buttonVariants()}>Post an idea</Link>}
          />
        ) : (
          <div className="grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:grid-flow-row-dense">
            {top.map((i, idx) => {
              const variant = idx === 0 ? 'feature' : idx === 1 ? 'compact' : 'default';
              return (
                <div
                  key={i.id}
                  className={cn('flex flex-col gap-2', idx === 0 && 'sm:col-span-2')}
                >
                  <ProjectCard
                    project={{ ...i, project_tags: [], help_needed: [] }}
                    hot={hotProjectIds.has(i.id)}
                    lenses={lensesOf(i.id)}
                    variant={variant}
                    className="flex-1"
                  />
                  {i.reason || i.following ? (
                    <p className="flex min-h-10 items-start gap-2 px-1 text-[0.8125rem] text-ink-2">
                      <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-marker ring-1 ring-marker-foreground/20" />
                      <span>
                        {i.following && <strong className="font-semibold text-foreground">You follow this. </strong>}
                        {i.reason}
                      </span>
                    </p>
                  ) : (
                    <p aria-hidden className="hidden min-h-10 lg:block" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <div className="container-content grid gap-x-10 gap-y-4 lg:grid-cols-2">
        <Section bare id="following" kicker="Your circle" title="From ideas you follow" className="min-w-0 py-6 sm:py-10 lg:order-2">
          {feed.length === 0 ? (
            <EmptyState
              compact
              art="people"
              title="Follow an idea to fill this rail"
              description="Its threads, needs and updates will land here, newest first."
              action={<Link href="/?view=all" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Browse ideas</Link>}
            />
          ) : (
            <ol className="relative grid gap-0 rounded-xl border border-border bg-card p-2">
              {feed.map((e) => {
                const d = describeFeedEvent(e);
                return (
                  <li key={e.id} className="relative">
                    <Link
                      href={d.href}
                      className="group grid grid-cols-[1.25rem_1fr] gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-sunken/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                    >
                      <span aria-hidden className="mt-1.5 size-2.5 justify-self-center rounded-full bg-primary ring-4 ring-primary-soft" />
                      <span className="min-w-0">
                        <span className="block text-sm leading-snug group-hover:text-primary">{d.text}</span>
                        <time dateTime={e.created_at} className="t-caption">{relativeTime(e.created_at)}</time>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </Section>
        <Section bare id="hot" kicker="Happening now" title="Hot threads" className="min-w-0 py-6 sm:py-10 lg:order-1">
          <HotThreads threads={hot} />
        </Section>
      </div>

      <ImpactPulse stats={stats} className="pb-16" />
    </main>
  );
}
