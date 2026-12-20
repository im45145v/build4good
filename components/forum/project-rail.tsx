import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { AvatarStack } from '@/components/brand/avatar';
import { LensRing } from '@/components/brand/lens-motifs';
import LensCoverage from '@/components/forum/lens-coverage';
import NeedsRail, { type OpenNeed } from '@/components/forum/needs-rail';
import ToggleButton from '@/components/forum/toggle-buttons';
import UpvoteButton from '@/components/upvote-button';
import ShareButton from '@/components/project/share-button';
import type { Coverage } from '@/lib/forum/lens';

export type RailPerson = { id: string; name: string | null; github_username: string | null; avatar_url: string | null };

function personLabel(p: RailPerson) {
  return p.name ?? p.github_username ?? 'Someone';
}

function TeamGlance({ slug, team, total }: { slug: string; team: RailPerson[]; total: number }) {
  return (
    <section aria-labelledby="rail-team-heading" className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 id="rail-team-heading" className="t-h4">
          At the table
        </h2>
        <p className="t-caption mt-0.5">
          {total > 0 ? (
            <>
              <span className="t-num font-semibold text-foreground">{total}</span> {total === 1 ? 'person' : 'people'} building this
            </>
          ) : (
            'No team yet. Offer a hand in Needs.'
          )}
        </p>
      </div>
      {team.length > 0 ? (
        <Link href={`/projects/${slug}?tab=team`} aria-label="See the team" className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <AvatarStack
            size={32}
            max={4}
            people={team.map((p) => ({ seed: p.id, name: personLabel(p), src: p.avatar_url }))}
          />
        </Link>
      ) : null}
    </section>
  );
}

/** Desktop rail (sticky): votes, follow, lenses present, open needs, team. */
export function ProjectRail({
  project,
  coverage,
  needs,
  needsTotal,
  team,
  teamTotal,
  upvoted,
  following,
  signedIn,
  nextPath,
}: {
  project: { id: string; slug: string; title: string; upvote_count: number };
  coverage: Coverage;
  needs: OpenNeed[];
  needsTotal: number;
  team: RailPerson[];
  teamTotal: number;
  upvoted: boolean;
  following: boolean;
  signedIn: boolean;
  nextPath: string;
}) {
  return (
    <div className="grid gap-4">
      <Card variant="raised" className="gap-4 p-4">
        <UpvoteButton
          projectId={project.id}
          initialCount={project.upvote_count}
          initialUpvoted={upvoted}
          nextPath={nextPath}
        />
        <div className="flex flex-wrap items-center gap-2">
          <ToggleButton kind="follow-project" id={project.id} initial={following} nextPath={nextPath} signedIn={signedIn} />
          <ShareButton title={project.title} />
        </div>
      </Card>

      <Card variant="default" className="p-4">
        <LensCoverage slug={project.slug} coverage={coverage} signedIn={signedIn} />
      </Card>

      <Card variant="flat" className="p-4">
        <NeedsRail slug={project.slug} needs={needs} total={needsTotal} />
      </Card>

      <Card variant="sunken" className="p-4">
        <TeamGlance slug={project.slug} team={team} total={teamTotal} />
      </Card>
    </div>
  );
}

/** Mobile: collapsed "At a glance" card above the tab content. */
export function AtAGlance({
  slug,
  coverage,
  needs,
  needsTotal,
  signedIn,
}: {
  slug: string;
  coverage: Coverage;
  needs: OpenNeed[];
  needsTotal: number;
  signedIn: boolean;
}) {
  const lenses = coverage.present.length;
  return (
    <details className="group rounded-xl border border-border bg-card shadow-xs lg:hidden">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 text-sm [&::-webkit-details-marker]:hidden">
        <LensRing slugs={coverage.present.map((p) => p.slug)} size={36} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block font-semibold">At a glance</span>
          <span className="t-caption">
            {lenses} {lenses === 1 ? 'lens' : 'lenses'} · {needsTotal} open {needsTotal === 1 ? 'need' : 'needs'}
          </span>
        </span>
        <span aria-hidden className="text-ink-3 transition-transform group-open:rotate-180">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </summary>
      <div className="grid gap-6 border-t border-dashed border-input p-4">
        <LensCoverage slug={slug} coverage={coverage} signedIn={signedIn} idPrefix="m-" />
        <NeedsRail slug={slug} needs={needs} total={needsTotal} idPrefix="m-" />
      </div>
    </details>
  );
}

/** Mobile sticky action bar. Safe-area aware; hidden on desktop. */
export function MobileActionBar({
  project,
  upvoted,
  following,
  signedIn,
  nextPath,
}: {
  project: { id: string; slug: string; upvote_count: number };
  upvoted: boolean;
  following: boolean;
  signedIn: boolean;
  nextPath: string;
}) {
  const newHref = `/projects/${project.slug}/t/new`;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/92 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_oklch(0.3_0.03_60/0.25)] backdrop-blur-xl lg:hidden">
      <div className="mx-auto flex max-w-xl items-center gap-2">
        <div className="w-[7.25rem] shrink-0">
          <UpvoteButton
            projectId={project.id}
            initialCount={project.upvote_count}
            initialUpvoted={upvoted}
            nextPath={nextPath}
            showProgress={false}
          />
        </div>
        <ToggleButton kind="follow-project" id={project.id} initial={following} nextPath={nextPath} signedIn={signedIn} className="max-[380px]:px-2" />
        <Link
          href={signedIn ? newHref : `/login?next=${encodeURIComponent(newHref)}`}
          className="edge-key ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground"
        >
          <Plus aria-hidden className="size-4" />
          Thread
        </Link>
      </div>
    </div>
  );
}
