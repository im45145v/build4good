import Link from 'next/link';
import { Hammer, Lightbulb, Plus, Rocket, Search, UsersRound, Layers } from 'lucide-react';
import ProjectCard from '@/components/project-card';
import ImpactPulse from '@/components/home/impact-pulse';
import NeedsPreview from '@/components/home/needs-preview';
import HotThreads from '@/components/home/hot-threads';
import HomeLensChip from '@/components/home/lens-chip';
import HomeJsonLd from '@/components/home/json-ld';
import { Section } from '@/components/home/section';
import type { loadLanding } from '@/lib/home/data';

const STEPS = [
  { Icon: Lightbulb, title: 'An idea', text: 'Someone posts a problem or an idea, in plain words.' },
  { Icon: Layers, title: 'Lenses weigh in', text: 'A lawyer, an architect, a designer and a coder each answer from their own angle.' },
  { Icon: UsersRound, title: 'A team forms', text: 'Small, specific needs turn goodwill into people with roles.' },
  { Icon: Hammer, title: 'They build', text: 'Milestones, tasks and updates keep it moving, with credit for everyone.' },
  { Icon: Rocket, title: 'It ships', text: 'The result is released, and a short retro helps the next idea.' },
];

export default function Landing({ data }: { data: Awaited<ReturnType<typeof loadLanding>> }) {
  const { stats, lenses, featured, needs, hot, disciplines } = data;
  return (
    <main className="relative overflow-hidden">
      <HomeJsonLd />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[28rem] max-w-3xl rounded-full bg-primary/15 blur-[130px]"
      />

      <section className="mx-auto max-w-6xl px-6 pt-16 pb-8">
        <p className="rise-in text-xs font-medium uppercase tracking-wide text-primary">build4good</p>
        <h1 className="rise-in mt-3 max-w-3xl font-heading text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          A workshop for ideas that help people
        </h1>
        <p className="rise-in mt-4 max-w-2xl text-lg text-muted-foreground">
          Post an idea. People with different skills, like law, architecture, design, health and code, weigh in
          from their own angle. A team forms, they build it, and it ships. Everyone gets credit.
        </p>
        <div className="rise-in mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/login"
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80"
          >
            Join the workshop
          </Link>
          <Link
            href="/projects/new"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-border px-5 text-sm font-medium transition-colors hover:bg-muted"
          >
            <Plus aria-hidden="true" className="size-4" />
            Post an idea
          </Link>
          <Link href="/?view=all" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            Browse all ideas
          </Link>
        </div>
        <form action="/search" method="GET" role="search" className="mt-6 flex max-w-xl gap-2">
          <label htmlFor="home-search" className="sr-only">Search ideas, threads, needs and people</label>
          <div className="relative flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="home-search"
              type="search"
              name="q"
              maxLength={200}
              placeholder="Search ideas, threads, needs and people"
              className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
            />
          </div>
          <button type="submit" className="h-10 rounded-lg bg-secondary px-4 text-sm font-medium transition-colors hover:bg-accent">Search</button>
        </form>
      </section>

      <ImpactPulse stats={stats} />

      <Section id="how" kicker="How it works" title="From a spark to something shipped">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map(({ Icon, title, text }, i) => (
            <li key={title} className="relative rounded-2xl border border-border/70 bg-card/50 p-4">
              <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span className="flex size-6 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Icon aria-hidden="true" className="size-3.5" />
                </span>
                Step {i + 1}
              </span>
              <h3 className="mt-2 font-medium">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted-foreground">
          A lens is your professional angle. <Link href="/ecosystem" className="text-primary underline-offset-4 hover:underline">Read how the community works</Link>.
        </p>
      </Section>

      <Section id="lenses" kicker="Many angles" title="Lenses that have joined" action={{ href: '/people', label: 'Meet the people' }}>
        <ul className="flex flex-wrap gap-2">
          {lenses.map((l) => (
            <li key={l.slug}>
              <Link href={`/people?lens=${l.slug}`} aria-label={`${l.name}: ${l.members} ${l.members === 1 ? 'person' : 'people'}`} className="rounded-full focus-visible:outline-2 focus-visible:outline-ring">
                <HomeLensChip slug={l.slug} count={l.members} />
              </Link>
            </li>
          ))}
        </ul>
        {lenses.length === 0 && <p className="text-sm text-muted-foreground">Be the first lens in the room.</p>}
      </Section>

      <Section id="featured" kicker="Featured ideas" title="Ideas worth building" action={{ href: '/?view=all', label: 'All ideas' }}>
        {featured.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border/70 p-6 text-sm text-muted-foreground">No ideas yet. Post the first one.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((p) => (
              <ProjectCard key={p.slug} project={p} />
            ))}
          </div>
        )}
      </Section>

      <div className="mx-auto grid max-w-6xl gap-2 lg:grid-cols-2">
        <Section id="needs" kicker="Small asks" title="Open needs" action={{ href: '/needs', label: 'All needs' }}>
          <NeedsPreview needs={needs} disciplines={disciplines} />
        </Section>
        <Section id="hot" kicker="Happening now" title="Hot threads">
          <HotThreads threads={hot} />
        </Section>
      </div>

      <section className="mx-auto max-w-6xl px-6 py-12">
        <div className="rounded-3xl border border-primary/30 bg-primary/10 p-8 text-center">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">Bring your angle</h2>
          <p className="mx-auto mt-2 max-w-xl text-muted-foreground">
            You do not need to code. Ten minutes of honest input from your own field can change what gets built.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/login" className="inline-flex h-11 items-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80">
              Join and add your lens
            </Link>
            <Link href="/projects/new" className="inline-flex h-11 items-center rounded-lg border border-border px-5 text-sm font-medium transition-colors hover:bg-background">
              Post an idea
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
