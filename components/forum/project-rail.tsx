import LensCoverage from '@/components/forum/lens-coverage';
import NeedsRail, { type OpenNeed } from '@/components/forum/needs-rail';
import ToggleButton from '@/components/forum/toggle-buttons';
import UpvoteButton from '@/components/upvote-button';
import ShareButton from '@/components/project/share-button';
import type { Coverage } from '@/lib/forum/lens';

/** Desktop rail (sticky): votes, follow, lenses present, open needs. */
export function ProjectRail({
  project,
  coverage,
  needs,
  upvoted,
  following,
  signedIn,
  nextPath,
}: {
  project: { id: string; slug: string; title: string; upvote_count: number };
  coverage: Coverage;
  needs: OpenNeed[];
  upvoted: boolean;
  following: boolean;
  signedIn: boolean;
  nextPath: string;
}) {
  return (
    <div className="space-y-5 rounded-2xl border border-border/70 bg-card/50 p-5">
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
      <hr className="border-border/60" />
      <LensCoverage slug={project.slug} coverage={coverage} signedIn={signedIn} />
      <hr className="border-border/60" />
      <NeedsRail slug={project.slug} needs={needs} />
    </div>
  );
}

/** Mobile: collapsed "At a glance" card above the tab content. */
export function AtAGlance({
  slug,
  coverage,
  needs,
  signedIn,
}: {
  slug: string;
  coverage: Coverage;
  needs: OpenNeed[];
  signedIn: boolean;
}) {
  const lenses = coverage.present.length;
  return (
    <details className="group rounded-2xl border border-border/70 bg-card/50 lg:hidden">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span>At a glance</span>
        <span className="text-xs font-normal text-muted-foreground">
          {lenses} {lenses === 1 ? 'lens' : 'lenses'} · {needs.length} open {needs.length === 1 ? 'need' : 'needs'}
        </span>
      </summary>
      <div className="space-y-5 border-t border-border/60 p-4">
        <LensCoverage slug={slug} coverage={coverage} signedIn={signedIn} idPrefix="m-" />
        <NeedsRail slug={slug} needs={needs} idPrefix="m-" />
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
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-xl items-center gap-2">
        <div className="w-28 shrink-0">
          <UpvoteButton
            projectId={project.id}
            initialCount={project.upvote_count}
            initialUpvoted={upvoted}
            nextPath={nextPath}
            showProgress={false}
          />
        </div>
        <ToggleButton kind="follow-project" id={project.id} initial={following} nextPath={nextPath} signedIn={signedIn} />
        <a
          href={signedIn ? newHref : `/login?next=${encodeURIComponent(newHref)}`}
          className="ml-auto inline-flex min-h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Start a thread
        </a>
      </div>
    </div>
  );
}
