import type { Metadata } from 'next';
import Link from 'next/link';
import {
  BadgeCheck, Bot, Hammer, Layers, MessagesSquare, ShieldCheck, TrendingUp, UsersRound,
} from 'lucide-react';
import { LensBadge } from '@/components/brand/lens-badge';
import { LensDots } from '@/components/brand/lens-motifs';
import { buttonVariants } from '@/components/ui/button';
import { StatusPill } from '@/components/ui/chip';
import { DISCIPLINES } from '@/lib/disciplines';

export const metadata: Metadata = {
  title: 'How the community works — build4good',
  description:
    'Lenses, threads, needs, teams, ranks, AI helpers and safety: a plain-language guide to how build4good works.',
  alternates: { canonical: '/ecosystem' },
};

const SECTIONS = [
  {
    id: 'lenses', Icon: Layers, title: 'Lenses',
    body: 'A lens is your professional angle: law, architecture, design, health, funding, code and more. When you reply to a thread you can say which lens you speak from. It is context, not a credential. Professional lenses (law, architecture, health, funding) automatically carry a short note that the reply is peer input, not formal advice.',
  },
  {
    id: 'threads', Icon: MessagesSquare, title: 'Threads',
    body: 'Every idea has typed threads: discussion, question, critique request, expert wanted, resource, update and retro. Asking for a critique or an expert from a specific lens notifies people with that lens. Replies nest one level so conversations stay readable. Authors can accept an answer, and maintainers can pin a decision so it does not get lost.',
  },
  {
    id: 'needs', Icon: Hammer, title: 'Needs and “I can help”',
    body: 'A need is a small, specific ask with a lens, a size and a time estimate: review a donor agreement (30 minutes), audit a map with a screen reader (3 hours), build a prototype (6 weeks). Say “I can help” with a short note. The maintainer accepts or declines kindly, and accepting puts you on the team.',
  },
  {
    id: 'teams', Icon: UsersRound, title: 'Teams, milestones and updates',
    body: 'Teams record who does what by lens. Maintainers set milestones and tasks, post short updates and link to the repo, demo and docs. Done tasks, accepted answers and updates are written to a contribution ledger, so a legal review counts as much as a commit.',
  },
  {
    id: 'ranks', Icon: TrendingUp, title: 'Ranks (trust levels)',
    body: 'New members can read, reply and help straight away, within gentle rate limits. As you add a skills profile, post helpful replies and earn helpful reactions, your trust level rises from New to Member to Trusted. A higher level means higher limits and the ability to endorse others. Stewards are chosen by admins. There are no leaderboards and no downvotes.',
  },
  {
    id: 'ai', Icon: Bot, title: 'AI helpers',
    body: 'Optional helpers can summarise a long thread, suggest which lenses are missing, or draft a first reply you then edit. They are clearly labelled, never post for you, and their output can be reported like anything else. You stay the author of what you publish.',
  },
  {
    id: 'safety', Icon: ShieldCheck, title: 'Safety',
    body: 'Anyone signed in can report a post. Several established members, or one moderator, can hold content for review. Moderators explain what rule was broken, and every action is logged. Links from brand-new accounts are held. Emails are never shown, you can hide yourself from search, and credentials are shown as self-declared unless an admin has verified them. A verified badge never removes the advice disclaimer.',
  },
  {
    id: 'credit', Icon: BadgeCheck, title: 'Credit',
    body: 'Your profile lists accepted work and helpful replies, not just code. Endorsements by lens come from people you have actually worked with.',
  },
] as const;

const LIFECYCLE = ['idea', 'needs-repo', 'active', 'shipped'];

export default function EcosystemPage() {
  return (
    <main className="page-shell relative overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[30rem] bg-blueprint opacity-40 mask-fade-b" />
      <div className="container-content">
        <header className="mb-10 grid gap-5 sm:mb-14">
          <p className="t-eyebrow reveal">
            <span aria-hidden className="size-1.5 rounded-full bg-marker ring-1 ring-marker-foreground/20" />
            Ecosystem
          </p>
          <h1 className="t-display reveal max-w-[18ch]" style={{ ['--i' as string]: 1 } as React.CSSProperties}>
            How the community <span className="marker-underline">works</span>
          </h1>
          <p className="t-lead reveal" style={{ ['--i' as string]: 2 } as React.CSSProperties}>
            build4good is a forum for ideas with a workshop attached. People bring different skills, talk an idea through from
            their own angle, and the ones who want to build it come together as a team.
          </p>
          <div className="reveal flex flex-wrap items-center gap-2" style={{ ['--i' as string]: 3 } as React.CSSProperties} aria-label="The idea lifecycle">
            {LIFECYCLE.map((s, i) => (
              <span key={s} className="inline-flex items-center gap-2">
                <StatusPill status={s} size="md" />
                {i < LIFECYCLE.length - 1 && <span aria-hidden className="h-px w-5 bg-input sm:w-8" />}
              </span>
            ))}
          </div>
        </header>

        <div className="grid gap-10 lg:grid-cols-[13rem_1fr] lg:gap-16">
          <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
            <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:gap-0.5 lg:overflow-visible lg:border-l lg:border-border lg:px-0 lg:pb-0 [scrollbar-width:none]">
              {SECTIONS.map((s, i) => (
                <li key={s.id} className="shrink-0">
                  <a
                    href={`#${s.id}`}
                    className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-sm text-ink-2 transition-colors hover:border-input hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring lg:-ml-px lg:rounded-none lg:border-0 lg:border-l-2 lg:border-transparent lg:bg-transparent lg:px-4 lg:py-1.5 lg:hover:border-primary"
                  >
                    <span className="hidden font-display text-xs text-ink-3 t-num lg:inline">{String(i + 1).padStart(2, '0')}</span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="grid max-w-[46rem] gap-14 sm:gap-16">
            {SECTIONS.map(({ id, Icon, title, body }, i) => (
              <section key={id} id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24">
                <div className="mb-3 flex items-center gap-3">
                  <span className="font-display text-5xl font-semibold leading-none text-primary/25 t-num" aria-hidden>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary-soft-foreground">
                    <Icon aria-hidden className="size-5" />
                  </span>
                </div>
                <h2 id={`${id}-h`} className="t-h2">{title}</h2>
                <p className="t-body mt-3 max-w-[62ch] text-ink-2">{body}</p>
                {id === 'lenses' && (
                  <div className="mt-6 grid gap-4 rounded-xl border border-border bg-sunken/60 p-5">
                    <LensDots slugs={DISCIPLINES.map((d) => d.slug)} max={16} size={32} />
                    <ul className="flex flex-wrap gap-2">
                      {DISCIPLINES.map((d) => (
                        <li key={d.slug}><LensBadge slug={d.slug} size="md" /></li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            ))}

            <section className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-dashed border-input pt-8">
              <Link href="/login" className={buttonVariants({ size: 'lg' })}>Join and add your lens</Link>
              <Link href="/needs" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">Browse open needs</Link>
              <Link href="/projects/new" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">Post an idea</Link>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
