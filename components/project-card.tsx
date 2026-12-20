import Link from 'next/link';
import { ArrowUp, Flame, HandHelping, MessageSquare, Sparkles } from 'lucide-react';
import { cn } from 'cn';
import { Card } from '@/components/ui/card';
import { StatusPill, Tag } from '@/components/ui/chip';
import { Meter } from '@/components/ui/meter';
import { LensRing, LensDots } from '@/components/brand/lens-motifs';
import { REPO_UPVOTE_THRESHOLD } from '@/lib/constants';

export type ProjectTag = { slug: string; label: string };

export type ProjectCardData = {
  id?: string;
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

export type ProjectCardVariant = 'default' | 'feature' | 'compact' | 'row';

function Counts({ project, hot }: { project: ProjectCardData; hot: boolean }) {
  const threads = project.thread_count ?? project.comments?.[0]?.count ?? 0;
  const openNeeds = project.open_needs_count ?? 0;
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[0.8125rem] text-ink-2">
      <span className="inline-flex items-center gap-1 font-semibold text-foreground t-num">
        <ArrowUp aria-hidden className="size-3.5 text-primary" />
        {project.upvote_count}
        <span className="sr-only"> upvotes</span>
      </span>
      <span className="inline-flex items-center gap-1 t-num">
        <MessageSquare aria-hidden className="size-3.5" />
        {threads}
        <span className="sr-only"> {threads === 1 ? 'thread' : 'threads'}</span>
      </span>
      {openNeeds > 0 && (
        <span className="inline-flex items-center gap-1 font-medium text-primary t-num">
          <HandHelping aria-hidden className="size-3.5" />
          {openNeeds} open {openNeeds === 1 ? 'need' : 'needs'}
        </span>
      )}
      {hot && (
        <span className="inline-flex items-center gap-1 font-semibold text-warning" title="2+ upvotes this week">
          <Flame aria-hidden className="size-3.5" />
          Hot
        </span>
      )}
    </div>
  );
}

/**
 * Idea card. `variant`:
 *  default  the grid card: lens ring + status, summary, help chips, vote meter
 *  feature  large bento card: serif title, longer summary
 *  compact  tighter card for bento sides
 *  row      one-line-ish list row for the directory list layout
 * `lenses` = slugs of lenses that have contributed (drives the ring); omit and the ring shows 0.
 */
export default function ProjectCard({
  project,
  hot = false,
  lenses = [],
  variant = 'default',
  className,
}: {
  project: ProjectCardData;
  hot?: boolean;
  lenses?: string[];
  variant?: ProjectCardVariant;
  className?: string;
}) {
  const tags = project.project_tags
    .map((entry) => entry.tags)
    .filter((tag): tag is ProjectTag => Boolean(tag));
  const progress = Math.min(project.upvote_count, REPO_UPVOTE_THRESHOLD);
  const reached = project.upvote_count >= REPO_UPVOTE_THRESHOLD;
  const help = (project.help_needed ?? []).filter(Boolean).slice(0, variant === 'feature' ? 4 : 3);
  const href = `/projects/${project.slug}`;
  const isIdea = project.status === 'idea';

  // No slug = a live preview (idea form): render plain text, never a link to a non-route.
  const title = project.slug ? (
    <Link
      href={href}
      className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
    >
      {project.title}
    </Link>
  ) : (
    <span>{project.title}</span>
  );

  if (variant === 'row') {
    return (
      <Card
        variant="interactive"
        className={cn('flex-row items-center gap-4 px-4 py-3 sm:gap-5', className)}
      >
        <LensRing slugs={lenses} size={44} className="hidden sm:block" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="t-h4 min-w-0 truncate group-hover/card:text-primary">{title}</h3>
            <StatusPill status={project.status} />
            {project.featured && <Sparkles aria-label="Featured" className="size-3.5 text-primary" />}
          </div>
          <p className="mt-0.5 line-clamp-1 text-sm text-ink-2">{project.summary}</p>
        </div>
        <div className="hidden shrink-0 md:block">
          <Counts project={project} hot={hot} />
        </div>
        <div className="shrink-0 text-right md:hidden">
          <span className="inline-flex items-center gap-1 text-sm font-semibold t-num">
            <ArrowUp aria-hidden className="size-3.5 text-primary" />
            {project.upvote_count}
          </span>
        </div>
      </Card>
    );
  }

  const feature = variant === 'feature';
  const compact = variant === 'compact';

  return (
    <Card
      variant={feature ? 'featured' : 'interactive'}
      className={cn(
        'h-full gap-0',
        feature ? 'p-6 sm:p-8 lift' : compact ? 'p-4' : 'p-5',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={project.status} />
          {project.featured && !feature && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
              <Sparkles aria-hidden className="size-3.5" />
              Featured
            </span>
          )}
          {feature && (
            <span className="inline-flex items-center gap-1 rounded-full bg-marker px-2 py-0.5 text-xs font-semibold text-marker-foreground">
              <Sparkles aria-hidden className="size-3.5" />
              {project.featured ? 'Featured' : 'Top idea'}
            </span>
          )}
        </div>
        <LensRing slugs={lenses} size={feature ? 64 : compact ? 36 : 44} />
      </div>

      <h3
        className={cn(
          'mt-3 font-heading font-semibold leading-snug group-hover/card:text-primary',
          feature ? 't-h1 !text-[clamp(1.6rem,1.2rem+1.6vw,2.4rem)] mt-5' : compact ? 'text-base' : 't-h3'
        )}
      >
        {title}
      </h3>

      <p
        className={cn(
          'mt-2 text-ink-2',
          feature ? 'line-clamp-5 text-base leading-relaxed sm:text-lg' : compact ? 'line-clamp-2 text-[0.8125rem] leading-relaxed' : 'line-clamp-3 text-sm leading-relaxed'
        )}
      >
        {project.summary}
      </p>

      {!compact && lenses.length > 0 && (
        <div className="mt-3 flex items-center gap-2 text-xs text-ink-3">
          <LensDots slugs={lenses} max={feature ? 8 : 5} size={feature ? 26 : 22} />
          <span>{lenses.length === 1 ? '1 lens' : `${lenses.length} lenses`} weighed in</span>
        </div>
      )}

      {!compact && help.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <HandHelping aria-label="Help needed" className="size-3.5 text-primary" />
          {help.map((item) => (
            <span key={item} className="rounded-md bg-primary-soft px-1.5 py-0.5 text-xs font-medium text-primary-soft-foreground">
              {item}
            </span>
          ))}
        </div>
      )}

      {!compact && tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {tags.slice(0, feature ? 5 : 3).map((tag) => (
            <Tag key={tag.slug}>{tag.label}</Tag>
          ))}
        </div>
      )}

      <div className="mt-auto grid gap-3 pt-4">
        {isIdea && !compact && (
          <div className="grid gap-1.5">
            <Meter
              value={progress}
              steps={REPO_UPVOTE_THRESHOLD}
              label={`${progress} of ${REPO_UPVOTE_THRESHOLD} upvotes toward a repo`}
            />
            <span className="t-caption t-num">
              {reached ? 'Ready for a repo' : `${progress} of ${REPO_UPVOTE_THRESHOLD} upvotes to open a repo`}
            </span>
          </div>
        )}
        <Counts project={project} hot={hot} />
      </div>
    </Card>
  );
}
