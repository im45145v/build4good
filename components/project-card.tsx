import Link from 'next/link';
import { ArrowUp, Sparkles } from 'lucide-react';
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
  project_tags: { tags: ProjectTag | null }[];
};

export default function ProjectCard({ project }: { project: ProjectCardData }) {
  const tags = project.project_tags
    .map((entry) => entry.tags)
    .filter((tag): tag is ProjectTag => Boolean(tag));
  const progress = Math.min(project.upvote_count, REPO_UPVOTE_THRESHOLD);
  const statusLabel =
    STATUS_LABELS[project.status as ProjectStatus] ?? project.status;

  return (
    <article className="group flex flex-col rounded-2xl border border-border/70 bg-card/50 p-5 transition-colors hover:border-primary/40">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-heading text-lg font-semibold leading-snug">
          <Link
            href={`/projects/${project.slug}`}
            className="transition-colors group-hover:text-primary"
          >
            {project.title}
          </Link>
        </h3>
        <span className="shrink-0 rounded-full border border-border/70 px-2 py-0.5 text-xs text-muted-foreground">
          {statusLabel}
        </span>
      </div>

      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
        {project.summary}
      </p>

      {tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <TagBadge key={tag.slug} slug={tag.slug} label={tag.label} />
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <ArrowUp className="size-3.5 text-primary" />
          {project.upvote_count} upvotes
        </span>
        <span>
          {progress}/{REPO_UPVOTE_THRESHOLD} to open a repo
        </span>
        {project.featured && (
          <span className="ml-auto inline-flex items-center gap-1 text-primary">
            <Sparkles className="size-3.5" />
            Featured
          </span>
        )}
      </div>
    </article>
  );
}