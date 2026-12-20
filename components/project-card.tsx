import Link from 'next/link';
import { ArrowUp, Flame, HandHelping, MessageSquare, Sparkles } from 'lucide-react';
import { cn } from 'cn';
import TagBadge from '@/components/tag-badge';
import { REPO_UPVOTE_THRESHOLD, STATUS_LABELS, type ProjectStatus } from '@/lib/constants';

export type ProjectTag = { slug: string; label: string };

export type ProjectCardData = {
  slug: string;
  title: string;
  summary: string;
  status: string;
  upvote_count: number;
  featured: boolean;
  help_needed?: string[] | null;
  comments?: { count: number }[] | null;
  thread_count?: number | null;
  open_needs_count?: number | null;
  project_tags: { tags: ProjectTag | null }[];
};

const STATUS_STYLES: Record<string, string> = {
  idea: 'border-border/70 text-muted-foreground',
  'needs-repo': 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  active: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  sponsored: 'border-violet-500/40 bg-violet-500/10 text-violet-600 dark:text-violet-400',
  shipped: 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400',
  archived: 'border-border/70 text-muted-foreground opacity-70',
  paused: 'border-border/70 text-muted-foreground opacity-70',
};

export default function ProjectCard({
  project,
  hot = false,
}: {
  project: ProjectCardData;
  hot?: boolean;
}) {
  const tags = project.project_tags
    .map((entry) => entry.tags)
    .filter((tag): tag is ProjectTag => Boolean(tag));
  const progress = Math.min(project.upvote_count, REPO_UPVOTE_THRESHOLD);
  const reached = project.upvote_count >= REPO_UPVOTE_THRESHOLD;
  const statusLabel =
    STATUS_LABELS[project.status as ProjectStatus] ?? project.status;
  const threads = project.thread_count ?? project.comments?.[0]?.count ?? 0;
  const openNeeds = project.open_needs_count ?? 0;
  const help = (project.help_needed ?? []).filter(Boolean).slice(0, 3);

  return (
    <article className="group relative flex flex-col rounded-2xl border border-border/70 bg-card/50 p-5 transition-colors hover:border-primary/40 focus-within:border-primary/40">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-heading text-lg font-semibold leading-snug">
          <Link
            href={`/projects/${project.slug}`}
            className="transition-colors group-hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
          >
            {project.title}
          </Link>
        </h3>
        <span
          className={cn(
            'shrink-0 rounded-full border px-2 py-0.5 text-xs',
            STATUS_STYLES[project.status] ?? STATUS_STYLES.idea
          )}
        >
          {statusLabel}
        </span>
      </div>

      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
        {project.summary}
      </p>

      {help.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <HandHelping aria-label="Help needed" className="size-3.5 text-primary" />
          {help.map((item) => (
            <span
              key={item}
              className="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs text-primary"
            >
              {item}
            </span>
          ))}
        </div>
      )}

      {tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <TagBadge key={tag.slug} slug={tag.slug} label={tag.label} />
          ))}
        </div>
      )}

      <div className="mt-auto pt-4">
        {project.status === 'idea' && (
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={REPO_UPVOTE_THRESHOLD}
            aria-valuenow={progress}
            aria-label={`${progress} of ${REPO_UPVOTE_THRESHOLD} upvotes toward a repo`}
            className="mb-3 flex gap-1"
          >
            {Array.from({ length: REPO_UPVOTE_THRESHOLD }).map((_, i) => (
              <span
                key={i}
                className={cn(
                  'h-1.5 flex-1 rounded-full',
                  i < progress ? 'bg-primary' : 'bg-muted'
                )}
              />
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ArrowUp aria-hidden="true" className="size-3.5 text-primary" />
            {project.upvote_count}
            <span className="sr-only"> upvotes</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MessageSquare aria-hidden="true" className="size-3.5" />
            {threads}
            <span className="sr-only"> {threads === 1 ? 'thread' : 'threads'}</span>
          </span>
          {openNeeds > 0 && (
            <span className="inline-flex items-center gap-1.5 text-primary">
              <HandHelping aria-hidden="true" className="size-3.5" />
              {openNeeds} open {openNeeds === 1 ? 'need' : 'needs'}
            </span>
          )}
          {project.status === 'idea' && (
            <span>
              {reached ? 'Ready for a repo' : `${progress}/${REPO_UPVOTE_THRESHOLD} to open a repo`}
            </span>
          )}
          <span className="ml-auto inline-flex items-center gap-3">
            {hot && (
              <span className="inline-flex items-center gap-1 text-orange-500" title="2+ upvotes this week">
                <Flame className="size-3.5" />
                Hot
              </span>
            )}
            {project.featured && (
              <span className="inline-flex items-center gap-1 text-primary">
                <Sparkles className="size-3.5" />
                Featured
              </span>
            )}
          </span>
        </div>
      </div>
    </article>
  );
}
