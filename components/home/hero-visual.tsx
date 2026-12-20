import Link from 'next/link';
import { ArrowUp, MessageSquare } from 'lucide-react';
import { cn } from 'cn';
import { DISCIPLINES } from '@/lib/disciplines';
import { LensGlyph, LensRing } from '@/components/brand/lens-motifs';
import { StatusPill } from '@/components/ui/chip';
import type { ProjectCardData } from '@/components/project-card';

type Idea = ProjectCardData & { id?: string };

const FALLBACK: Idea[] = [
  { slug: '', title: 'A flood map people can actually read', summary: '', status: 'idea', upvote_count: 2, featured: false, project_tags: [] },
  { slug: '', title: 'Plain-language tenancy rights', summary: '', status: 'active', upvote_count: 5, featured: false, project_tags: [] },
  { slug: '', title: 'Open bus times for small towns', summary: '', status: 'needs-repo', upvote_count: 3, featured: false, project_tags: [] },
];

const FAN = [
  { pos: 'left-[4%] top-[6%] z-10', rot: '-rotate-[7deg]' },
  { pos: 'right-[2%] top-[30%] z-20', rot: 'rotate-[5deg]' },
  { pos: 'left-[9%] bottom-[7%] z-30', rot: '-rotate-[2deg]' },
];

/**
 * Landing hero focal visual: three real idea cards fanned in the middle of a slow "lens orbit"
 * (all 16 lens glyphs on a ring). Pure CSS/SVG, server-rendered, reduced-motion safe.
 */
function IdeaMini({ p, coverage, raised }: { p: Idea; coverage: Map<string, string[]>; raised?: boolean }) {
  return (
    <div className={cn('paper flex w-full flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:p-4', raised && 'bg-raised shadow-lg')}>
      <div className="flex items-center justify-between gap-2">
        <StatusPill status={p.status} />
        <LensRing slugs={(p.id && coverage.get(p.id)) || []} size={34} />
      </div>
      <p className="font-heading text-[0.95rem] font-semibold leading-snug sm:text-[1.05rem] line-clamp-2">{p.title}</p>
      <div className="flex items-center gap-3 text-xs text-ink-2 t-num">
        <span className="inline-flex items-center gap-1 font-semibold text-foreground">
          <ArrowUp aria-hidden className="size-3 text-primary" />
          {p.upvote_count}
        </span>
        <span className="inline-flex items-center gap-1">
          <MessageSquare aria-hidden className="size-3" />
          {p.thread_count ?? 0}
        </span>
      </div>
    </div>
  );
}

/** Phones: two fanned cards over a thin ring, with the 16 lenses as a swipeable strip underneath (no glyph/card collisions). */
function MobileVisual({ cards, coverage, linked }: { cards: Idea[]; coverage: Map<string, string[]>; linked: boolean }) {
  const wrap = (p: Idea, node: React.ReactNode) =>
    linked && p.slug ? (
      <Link href={`/projects/${p.slug}`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">{node}</Link>
    ) : (
      node
    );
  return (
    <div className="grid gap-5 sm:hidden" aria-label="Ideas in the workshop">
      <div className="relative mx-auto h-[15.5rem] w-full max-w-[22rem]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden className="absolute inset-0 size-full text-foreground/15" fill="none">
          <circle cx="50" cy="50" r="48" stroke="currentColor" strokeWidth="0.3" strokeDasharray="0.8 1.8" />
          <circle cx="50" cy="50" r="34" stroke="currentColor" strokeWidth="0.3" />
        </svg>
        <div aria-hidden className="absolute inset-x-[12%] inset-y-[18%] rounded-full bg-primary-soft/70 blur-3xl" />
        <div className="reveal absolute left-0 top-3 z-10 w-[64%] -rotate-[5deg]" style={{ ['--i' as string]: 3 } as React.CSSProperties}>
          {wrap(cards[0], <IdeaMini p={cards[0]} coverage={coverage} />)}
        </div>
        <div className="reveal absolute bottom-3 right-0 z-20 w-[64%] rotate-[4deg]" style={{ ['--i' as string]: 4 } as React.CSSProperties}>
          {wrap(cards[1], <IdeaMini p={cards[1]} coverage={coverage} raised />)}
        </div>
      </div>
      <ul className="-mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)] [&::-webkit-scrollbar]:hidden" aria-label="Lenses">
        {DISCIPLINES.map((d) => (
          <li key={d.slug} className="snap-start">
            <LensGlyph slug={d.slug} size={36} className="bg-card shadow-xs" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function HeroVisual({
  ideas,
  coverage,
  linked = true,
}: {
  ideas: Idea[];
  coverage: Map<string, string[]>;
  linked?: boolean;
}) {
  const cards = (ideas.length >= 3 ? ideas : [...ideas, ...FALLBACK]).slice(0, 3);
  const n = DISCIPLINES.length;
  return (
    <>
    <MobileVisual cards={cards} coverage={coverage} linked={linked} />
    <div className="relative mx-auto hidden aspect-square w-full max-w-[34rem] select-none sm:block">
      {/* concentric hairlines */}
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full text-foreground/15" fill="none">
        <circle cx="50" cy="50" r="47" stroke="currentColor" strokeWidth="0.25" strokeDasharray="0.6 1.6" />
        <circle cx="50" cy="50" r="33" stroke="currentColor" strokeWidth="0.25" />
        <circle cx="50" cy="50" r="20" stroke="currentColor" strokeWidth="0.25" strokeDasharray="1 1.6" />
      </svg>
      <div aria-hidden className="absolute inset-[14%] rounded-full bg-primary-soft/70 blur-3xl" />
      <div aria-hidden className="absolute inset-[30%] rounded-full bg-marker-soft/80 blur-3xl" />

      {/* orbit: rotates slowly; each glyph counter-rotates so it stays upright */}
      <div className="absolute inset-0 motion-safe:hero-orbit">
        {DISCIPLINES.map((d, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          const x = 50 + 46.5 * Math.cos(a);
          const y = 50 + 46.5 * Math.sin(a);
          return (
            <span
              key={d.slug}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${x}%`, top: `${y}%` }}
            >
              <span className="block motion-safe:hero-orbit-counter">
                <span className="reveal block" style={{ ['--i' as string]: i % 8 } as React.CSSProperties}>
                  <LensGlyph slug={d.slug} size={36} className="bg-card shadow-sm" />
                </span>
              </span>
            </span>
          );
        })}
      </div>

      {/* fanned idea cards */}
      {cards.map((p, i) => {
        const inner = <IdeaMini p={p} coverage={coverage} raised={i === 2} />;
        return (
          <div
            key={p.slug || p.title}
            className={cn('reveal absolute w-[58%] hover:z-40', FAN[i].pos)}
            style={{ ['--i' as string]: i + 3 } as React.CSSProperties}
          >
            <div className={cn('transition-transform duration-300 hover:-translate-y-1 hover:rotate-0', FAN[i].rot)}>
              {linked && p.slug ? (
                <Link href={`/projects/${p.slug}`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
                  {inner}
                </Link>
              ) : (
                inner
              )}
            </div>
          </div>
        );
      })}
    </div>
    </>
  );
}
