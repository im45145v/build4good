import type { Metadata } from 'next';
import Link from 'next/link';
import {
  BadgeCheck, Bot, Hammer, Layers, MessagesSquare, ShieldCheck, TrendingUp, UsersRound,
} from 'lucide-react';
import HomeLensChip from '@/components/home/lens-chip';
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

export default function EcosystemPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <p className="text-xs font-medium uppercase tracking-wide text-primary">Ecosystem</p>
      <h1 className="mt-3 font-heading text-4xl font-semibold tracking-tight">How the community works</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        build4good is a forum for ideas with a workshop attached. People bring different skills, talk an idea through from
        their own angle, and the ones who want to build it come together as a team.
      </p>

      <nav aria-label="On this page" className="mt-8 flex flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="rounded-full border border-border/70 px-3 py-1 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground">
            {s.title}
          </a>
        ))}
      </nav>

      <div className="mt-10 grid gap-5">
        {SECTIONS.map(({ id, Icon, title, body }) => (
          <section key={id} id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 rounded-2xl border border-border/70 bg-card/50 p-6">
            <h2 id={`${id}-h`} className="flex items-center gap-2 font-heading text-xl font-semibold">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              {title}
            </h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">{body}</p>
            {id === 'lenses' && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {DISCIPLINES.map((d) => (
                  <li key={d.slug}><HomeLensChip slug={d.slug} /></li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <section className="mt-12 flex flex-wrap items-center gap-4">
        <Link href="/login" className="inline-flex h-11 items-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/80">
          Join and add your lens
        </Link>
        <Link href="/needs" className="text-sm text-primary underline-offset-4 hover:underline">Browse open needs</Link>
        <Link href="/projects/new" className="text-sm text-primary underline-offset-4 hover:underline">Post an idea</Link>
      </section>
    </main>
  );
}
