import Link from 'next/link';
import { Clock, Hammer, Lightbulb, MessageSquarePlus, Plus, Search, Sparkles, UserRound, Compass, ArrowRight } from 'lucide-react';
import ProjectCard from '@/components/project-card';
import HotThreads from '@/components/home/hot-threads';
import HomeLensChip from '@/components/home/lens-chip';
import ImpactPulse from '@/components/home/impact-pulse';
import { Section } from '@/components/home/section';
import { relativeTime } from '@/components/project/time';
import { describeFeedEvent, pickFirstTenMinutes, rankIdeas, type FirstItem } from '@/lib/home/feed';
import type { loadForYou } from '@/lib/home/data';

const KIND_ICON: Record<FirstItem['kind'], typeof Hammer> = {
  need: Hammer,
  thread: MessageSquarePlus,
  idea: Lightbulb,
  profile: UserRound,
  'post-idea': Plus,
  explore: Compass,
};

export default function ForYou({ data }: { data: Awaited<ReturnType<typeof loadForYou>> }) {
  const { profile, disciplineSlugs, matches, openQuestions, candidates, followedIds, hotProjectIds, hot, feed, stats } = data;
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
  const top = ranked.slice(0, 9);

  return (
    <main className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[24rem] max-w-3xl rounded-full bg-primary/10 blur-[130px]" />

      <section className="mx-auto max-w-6xl px-6 pt-12 pb-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-primary">For you</p>
            <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight">
              {name ? `Welcome back, ${name}` : 'Welcome to the workshop'}
            </h1>
            {disciplineSlugs.length > 0 && (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                Your lenses:
                {disciplineSlugs.slice(0, 4).map((s) => <HomeLensChip key={s} slug={s} />)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/search" className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium transition-colors hover:bg-muted">
              <Search aria-hidden="true" className="size-4" />
              Search
            </Link>
            <Link href="/projects/new" className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80">
              <Plus aria-hidden="true" className="size-4" />
              Post an idea
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="first10-h" className="mx-auto max-w-6xl px-6 py-4">
        <div className="rounded-3xl border border-primary/30 bg-primary/5 p-5 sm:p-6">
          <h2 id="first10-h" className="flex items-center gap-2 font-heading text-xl font-semibold tracking-tight">
            <Sparkles aria-hidden="true" className="size-5 text-primary" />
            Your first 10 minutes
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Three small things that match {hasProfile ? 'your skills and time' : 'what most people start with'}. Any one is a good start.
          </p>
          <ol className="mt-4 grid gap-3 md:grid-cols-3">
            {first.map((item, i) => {
              const Icon = KIND_ICON[item.kind];
              return (
                <li key={`${item.kind}-${i}`} className="flex flex-col rounded-2xl border border-border/70 bg-card p-4">
                  <span className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon aria-hidden="true" className="size-3.5 text-primary" />
                      {i + 1} of 3
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock aria-hidden="true" className="size-3" />
                      about {item.minutes} min
                    </span>
                  </span>
                  <h3 className="mt-2 font-medium leading-snug">{item.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
                  <Link href={item.href} className="mt-auto inline-flex items-center gap-1 pt-3 text-sm font-medium text-primary underline-offset-4 hover:underline">
                    {item.cta}
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <Section id="ideas" kicker="Ranked for you" title="Ideas that fit" action={{ href: '/?view=all', label: 'Browse all ideas' }}>
        {top.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border/70 p-6 text-sm text-muted-foreground">No ideas yet. Post the first one.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {top.map((i) => (
              <div key={i.id} className="flex flex-col gap-2">
                <ProjectCard
                  project={{ ...i, project_tags: [], help_needed: [] }}
                  hot={hotProjectIds.has(i.id)}
                />
                {(i.reason || i.following) && (
                  <p className="px-1 text-xs text-muted-foreground">
                    {i.following ? 'You follow this. ' : ''}
                    {i.reason}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>

      <div className="mx-auto grid max-w-6xl gap-2 lg:grid-cols-2">
        <Section id="hot" kicker="Happening now" title="Hot threads">
          <HotThreads threads={hot} />
        </Section>
        <Section id="following" kicker="Your circle" title="From ideas you follow">
          {feed.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border/70 p-6 text-sm text-muted-foreground">
              Follow an idea to see its threads, needs and updates here. <Link href="/?view=all" className="text-primary underline-offset-4 hover:underline">Browse ideas</Link>.
            </p>
          ) : (
            <ul className="divide-y divide-border/60 rounded-2xl border border-border/70 bg-card/50">
              {feed.map((e) => {
                const d = describeFeedEvent(e);
                return (
                  <li key={e.id}>
                    <Link href={d.href} className="block px-4 py-3 text-sm transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring">
                      <span className="block leading-snug">{d.text}</span>
                      <time dateTime={e.created_at} className="text-xs text-muted-foreground">{relativeTime(e.created_at)}</time>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>

      <ImpactPulse stats={stats} />
      <div className="h-10" />
    </main>
  );
}
