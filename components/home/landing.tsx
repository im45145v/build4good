import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import ProjectCard from '@/components/project-card';
import ImpactPulse from '@/components/home/impact-pulse';
import NeedsPreview from '@/components/home/needs-preview';
import HotThreads from '@/components/home/hot-threads';
import HeroVisual from '@/components/home/hero-visual';
import HowItWorks from '@/components/home/how-it-works';
import LensGrid from '@/components/home/lens-grid';
import CtaBand from '@/components/home/cta-band';
import HomeJsonLd from '@/components/home/json-ld';
import { Section } from '@/components/home/section';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import type { loadLanding } from '@/lib/home/data';

export default function Landing({ data }: { data: Awaited<ReturnType<typeof loadLanding>> }) {
  const { stats, lenses, featured, needs, hot, disciplines, coverage } = data;
  const lensesOf = (id?: string) => (id ? coverage.get(id) ?? [] : []);
  const [lead, ...rest] = featured;
  return (
    <main className="relative overflow-hidden">
      <HomeJsonLd />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[46rem] bg-blueprint opacity-50 mask-fade-b" />

      <section className="container-content grid items-center gap-10 pb-10 pt-10 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:pb-16">
        <div className="grid gap-6">
          <p className="t-eyebrow reveal">
            <span aria-hidden className="size-1.5 rounded-full bg-marker ring-1 ring-marker-foreground/20" />
            build4good
          </p>
          <h1 className="t-display reveal" style={{ ['--i' as string]: 1 } as React.CSSProperties}>
            A workshop for ideas that <span className="marker-underline">help people</span>
          </h1>
          <p className="t-lead reveal" style={{ ['--i' as string]: 2 } as React.CSSProperties}>
            Post an idea. People with different skills, like law, architecture, design, health and code, weigh in
            from their own angle. A team forms, they build it, and it ships. Everyone gets credit.
          </p>
          <div className="reveal flex flex-wrap items-center gap-3" style={{ ['--i' as string]: 3 } as React.CSSProperties}>
            <Link href="/login" className={buttonVariants({ size: 'xl' })}>
              Join the workshop
            </Link>
            <Link href="/projects/new" className={buttonVariants({ size: 'xl', variant: 'outline' })}>
              <Plus aria-hidden className="size-4" />
              Post an idea
            </Link>
            <Link href="/?view=all" className="px-1 text-sm font-semibold text-primary underline-offset-4 hover:underline">
              Browse all ideas
            </Link>
          </div>
          <form
            action="/search"
            method="GET"
            role="search"
            className="reveal flex max-w-xl items-center gap-2 rounded-xl border border-input bg-card p-1.5 shadow-xs focus-within:ring-3 focus-within:ring-ring/35"
            style={{ ['--i' as string]: 4 } as React.CSSProperties}
          >
            <label htmlFor="home-search" className="sr-only">Search ideas, threads, needs and people</label>
            <Search aria-hidden className="ml-2.5 size-4 shrink-0 text-ink-3" />
            <input
              id="home-search"
              type="search"
              name="q"
              maxLength={200}
              placeholder="Search ideas, threads, needs and people"
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-3"
            />
            <button type="submit" className={buttonVariants({ variant: 'secondary' })}>Search</button>
          </form>
        </div>
        <HeroVisual ideas={featured.slice(0, 3)} coverage={coverage} />
      </section>

      <ImpactPulse stats={stats} className="pb-4" />

      <Section id="how" kicker="How it works" title="From a spark to something shipped">
        <HowItWorks />
      </Section>

      <Section id="lenses" kicker="Many angles" title="Lenses that have joined" action={{ href: '/people', label: 'Meet the people' }}>
        <LensGrid lenses={lenses} />
      </Section>

      <Section id="featured" kicker="Featured ideas" title="Ideas worth building" action={{ href: '/?view=all', label: 'All ideas' }}>
        {!lead ? (
          <EmptyState
            art="threads"
            title="No ideas yet"
            description="This is where the first ones will show up. Post one and ask for the angles you need."
            action={<Link href="/projects/new" className={buttonVariants()}>Post the first idea</Link>}
          />
        ) : (
          <div className="grid gap-4 sm:gap-5 lg:grid-cols-3 lg:grid-rows-2">
            <div className="lg:col-span-2 lg:row-span-2">
              <ProjectCard project={lead} lenses={lensesOf(lead.id)} variant="feature" />
            </div>
            {rest.slice(0, 2).map((p) => (
              <ProjectCard key={p.slug} project={p} lenses={lensesOf(p.id)} variant="compact" />
            ))}
            {rest.length > 2 && (
              <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:col-span-3 lg:grid-cols-3">
                {rest.slice(2).map((p) => (
                  <ProjectCard key={p.slug} project={p} lenses={lensesOf(p.id)} />
                ))}
              </div>
            )}
          </div>
        )}
      </Section>

      <div className="container-content grid gap-x-10 gap-y-4 lg:grid-cols-2">
        <Section bare id="needs" kicker="Small asks" title="Open needs" action={{ href: '/needs', label: 'All needs' }} className="min-w-0 py-6 sm:py-10">
          <NeedsPreview needs={needs} disciplines={disciplines} />
        </Section>
        <Section bare id="hot" kicker="Happening now" title="Hot threads" action={{ href: '/?view=all&sort=active', label: 'Active ideas' }} className="min-w-0 py-6 sm:py-10">
          <HotThreads threads={hot} />
        </Section>
      </div>

      <CtaBand />
    </main>
  );
}
