import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Lightbulb, GitBranch, Hammer, PackageCheck } from 'lucide-react';
import { REPO_UPVOTE_THRESHOLD } from '@/lib/constants';
import { REPO_URL } from '@/components/site-footer';

export const metadata: Metadata = {
  title: 'About — build4good',
  description:
    'build4good is a workshop for ideas that help people: a forum where different skills weigh in, teams form, and things get built and shipped.',
};

const STEPS = [
  { Icon: Lightbulb, title: 'Idea', text: 'Anyone posts a problem worth solving, and the kind of help it needs.' },
  { Icon: GitBranch, title: 'Needs repo', text: `At ${REPO_UPVOTE_THRESHOLD} upvotes the idea earns a repository and a Discord channel. Lenses keep weighing in on threads.` },
  { Icon: Hammer, title: 'Active', text: 'A team formed from open needs builds it in the open, with milestones and updates.' },
  { Icon: PackageCheck, title: 'Shipped', text: 'People use it, a retro captures what was learned, and anyone can continue it.' },
];

const FAQ = [
  {
    q: 'Who runs build4good?',
    a: 'It is a non-commercial, MIT-licensed public-good project maintained by volunteers.',
  },
  {
    q: 'How do ideas get a repository?',
    a: `Once an idea collects ${REPO_UPVOTE_THRESHOLD} upvotes it moves to "Needs repo" and the maintainers set one up.`,
  },
  {
    q: 'Can I contribute without writing code?',
    a: 'Yes, and most of the value comes from people who do not. Add your lens (law, architecture, design, health, translation and more) to a thread, or take on a small need from the needs board.',
  },
  {
    q: 'How is content moderated?',
    a: 'Anyone signed in can flag an idea or comment. Admins review flags and can hide content that breaks the community guidelines.',
  },
];

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <p className="text-xs font-medium uppercase tracking-wide text-primary">About</p>
      <h1 className="mt-3 font-heading text-4xl font-semibold tracking-tight">
        Good ideas deserve more than a bookmark.
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        build4good is a workshop for ideas that help people. Someone posts an idea; a lawyer, an
        architect, a designer, a clinician and a coder each respond from their own angle (their
        lens). Small, specific needs turn goodwill into a team, and every project stays open so
        anyone can pick it up where it left off.
      </p>
      <p className="mt-3">
        <Link href="/ecosystem" className="text-primary underline-offset-4 hover:underline">
          How the community works: lenses, threads, needs, teams, ranks and safety
        </Link>
      </p>

      <section aria-labelledby="how" className="mt-14">
        <h2 id="how" className="font-heading text-2xl font-semibold">How it works</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-4">
          {STEPS.map(({ Icon, title, text }, i) => (
            <li key={title} className="relative rounded-2xl border border-border/70 bg-card/50 p-5">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <p className="mt-3 text-xs text-muted-foreground">Step {i + 1}</p>
              <h3 className="font-heading font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              {i < STEPS.length - 1 && (
                <ArrowRight
                  aria-hidden="true"
                  className="absolute -right-3.5 top-1/2 z-10 hidden size-5 -translate-y-1/2 rounded-full bg-background text-primary sm:block"
                />
              )}
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="faq" className="mt-14">
        <h2 id="faq" className="font-heading text-2xl font-semibold">FAQ</h2>
        <div className="mt-4 divide-y divide-border/70 rounded-2xl border border-border/70">
          {FAQ.map((item) => (
            <details key={item.q} className="group p-5">
              <summary className="cursor-pointer list-none font-medium focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                {item.q}
              </summary>
              <p className="mt-2 text-sm text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mt-14 flex flex-wrap items-center gap-4">
        <Link
          href="/projects/new"
          className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/80"
        >
          Post an idea
        </Link>
        <a href={REPO_URL} rel="noopener noreferrer" className="text-sm text-primary hover:underline">
          Read the README and contribute on GitHub
        </a>
      </section>
    </main>
  );
}
