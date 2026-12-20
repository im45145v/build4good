import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ChevronDown, Eye, HeartHandshake, Layers, Scale } from 'lucide-react';
import { REPO_UPVOTE_THRESHOLD } from '@/lib/constants';
import { REPO_URL } from '@/components/site-footer';
import { buttonVariants } from '@/components/ui/button';
import { StatusPill } from '@/components/ui/chip';
import { LensDots } from '@/components/brand/lens-motifs';
import { DISCIPLINES } from '@/lib/disciplines';

export const metadata: Metadata = {
  title: 'About — build4good',
  description:
    'build4good is a workshop for ideas that help people: a forum where different skills weigh in, teams form, and things get built and shipped.',
};

const STAGES = [
  { status: 'idea', title: 'Idea', text: 'Anyone posts a problem worth solving, and the kind of help it needs.' },
  { status: 'needs-repo', title: 'Needs repo', text: `At ${REPO_UPVOTE_THRESHOLD} upvotes the idea earns a repository and a Discord channel. Lenses keep weighing in on threads.` },
  { status: 'active', title: 'Active', text: 'A team formed from open needs builds it in the open, with milestones and updates.' },
  { status: 'shipped', title: 'Shipped', text: 'People use it, a retro captures what was learned, and anyone can continue it.' },
];

const PRINCIPLES = [
  { Icon: Layers, title: 'Every angle counts', text: 'A legal review, a screen-reader audit and a commit are all real work, and all get credit.' },
  { Icon: Eye, title: 'Built in the open', text: 'Every project stays public so anyone can pick it up where it was left.' },
  { Icon: Scale, title: 'Peer input, not advice', text: 'Professional lenses carry a short note that a reply is a peer view, not formal advice.' },
  { Icon: HeartHandshake, title: 'Kind by default', text: 'No downvotes, no leaderboards. Moderators explain what rule was broken.' },
];

const FAQ = [
  { q: 'Who runs build4good?', a: 'It is a non-commercial, MIT-licensed public-good project maintained by volunteers.' },
  { q: 'How do ideas get a repository?', a: `Once an idea collects ${REPO_UPVOTE_THRESHOLD} upvotes it moves to "Needs repo" and the maintainers set one up.` },
  { q: 'Can I contribute without writing code?', a: 'Yes, and most of the value comes from people who do not. Add your lens (law, architecture, design, health, translation and more) to a thread, or take on a small need from the needs board.' },
  { q: 'How is content moderated?', a: 'Anyone signed in can flag an idea or comment. Admins review flags and can hide content that breaks the community guidelines.' },
];

export default function AboutPage() {
  return (
    <main className="page-shell relative overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-blueprint opacity-40 mask-fade-b" />
      <div className="container-content grid gap-16 sm:gap-24">
        {/* Hero */}
        <header className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr] lg:items-end">
          <div className="grid gap-5">
            <p className="t-eyebrow reveal">
              <span aria-hidden className="size-1.5 rounded-full bg-marker ring-1 ring-marker-foreground/20" />
              About
            </p>
            <h1 className="t-display reveal" style={{ ['--i' as string]: 1 } as React.CSSProperties}>
              Good ideas deserve more than <span className="marker-underline">a bookmark.</span>
            </h1>
          </div>
          <div className="reveal grid gap-4" style={{ ['--i' as string]: 2 } as React.CSSProperties}>
            <LensDots slugs={DISCIPLINES.map((d) => d.slug)} max={16} size={30} />
            <p className="t-small text-ink-2">Sixteen professional angles, one workshop table.</p>
          </div>
        </header>

        {/* Letter */}
        <section aria-label="What build4good is" className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-16">
          <p className="font-display text-2xl leading-snug text-primary" style={{ fontVariationSettings: '"SOFT" 70, "opsz" 48' }}>
            A forum for ideas, with a workshop attached.
          </p>
          <div className="grid gap-4">
            <p className="t-lead !max-w-[60ch] !text-foreground first-letter:float-left first-letter:mr-2 first-letter:font-display first-letter:text-6xl first-letter:font-semibold first-letter:leading-[0.85] first-letter:text-primary">
              build4good is a workshop for ideas that help people. Someone posts an idea; a lawyer, an architect, a designer, a
              clinician and a coder each respond from their own angle (their lens).
            </p>
            <p className="t-body max-w-[60ch] text-ink-2">
              Small, specific needs turn goodwill into a team, and every project stays open so anyone can pick it up where it left off.
            </p>
            <Link href="/ecosystem" className="group inline-flex w-fit items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline">
              How the community works: lenses, threads, needs, teams, ranks and safety
              <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </section>

        {/* Lifecycle */}
        <section aria-labelledby="how" className="grid gap-8">
          <div className="grid gap-2">
            <p className="t-eyebrow">
              <span aria-hidden className="size-1.5 rounded-full bg-marker ring-1 ring-marker-foreground/20" />
              The lifecycle
            </p>
            <h2 id="how" className="t-h1">How it works</h2>
          </div>
          <ol className="relative grid gap-6 lg:grid-cols-4 lg:gap-4">
            <span aria-hidden className="absolute bottom-6 left-5 top-6 w-px border-l border-dashed border-input lg:bottom-auto lg:left-[6%] lg:right-[6%] lg:top-5 lg:h-px lg:w-auto lg:border-l-0 lg:border-t" />
            {STAGES.map((s, i) => (
              <li key={s.status} className="relative grid grid-cols-[2.5rem_1fr] gap-4 lg:grid-cols-1 lg:gap-5">
                <span className="relative z-10 flex size-10 items-center justify-center rounded-full border border-border bg-background font-display text-lg font-semibold text-primary t-num">{i + 1}</span>
                <div className="grid content-start gap-2 rounded-xl border border-border bg-card p-5 shadow-xs">
                  <StatusPill status={s.status} size="md" className="w-fit" />
                  <h3 className="t-h3">{s.title}</h3>
                  <p className="text-sm leading-relaxed text-ink-2">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Principles */}
        <section aria-labelledby="principles" className="grid gap-8">
          <h2 id="principles" className="t-h1">What we hold to</h2>
          <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {PRINCIPLES.map(({ Icon, title, text }) => (
              <li key={title} className="grid grid-cols-[2.75rem_1fr] gap-4 border-t border-border pt-5">
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                  <Icon aria-hidden className="size-5" />
                </span>
                <div>
                  <h3 className="t-h3">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink-2">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq" className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-16">
          <div className="grid content-start gap-2">
            <h2 id="faq" className="t-h1">FAQ</h2>
            <p className="t-small text-ink-2">Short answers to the usual questions.</p>
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {FAQ.map((item) => (
              <details key={item.q} className="group border-b border-dashed border-input last:border-b-0 open:bg-sunken/50">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 t-h4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-3 transition-transform group-open:rotate-180" />
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-ink-2">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-dashed border-input pt-8">
          <Link href="/projects/new" className={buttonVariants({ size: 'lg' })}>Post an idea</Link>
          <a href={REPO_URL} rel="noopener noreferrer" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
            Read the README and contribute on GitHub
          </a>
        </section>
      </div>
    </main>
  );
}
