import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExternalLink, MessageSquare } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import {
  REPO_UPVOTE_THRESHOLD,
  STATUS_LABELS,
  type ProjectStatus,
} from '@/lib/constants';
import TagBadge from '@/components/tag-badge';
import UpvoteButton from '@/components/upvote-button';
import CommentList, { type CommentData } from '@/components/comment-list';
import CommentForm from '@/components/comment-form';
import FlagButton from '@/components/flag-button';

type Params = Promise<{ slug: string }>;

type ProjectTagRow = { tags: { slug: string; label: string } | null };

type ProjectDetail = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  body: string | null;
  status: string;
  help_needed: string[] | null;
  existing_repo_url: string | null;
  discord_channel_request: string | null;
  upvote_count: number;
  created_at: string;
  proposer: { name: string | null; github_username: string | null } | null;
  project_tags: ProjectTagRow[] | null;
};

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase
    .from('projects')
    .select('title, summary')
    .eq('slug', slug)
    .maybeSingle();

  if (!project) return { title: 'Idea not found — build4good' };

  return {
    title: `${project.title} — build4good`,
    description: project.summary,
    openGraph: {
      title: project.title,
      description: project.summary,
      type: 'article',
    },
  };
}

export default async function ProjectPage({ params }: { params: Params }) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: projectData } = await supabase
    .from('projects')
    .select(
      'id, slug, title, summary, body, status, help_needed, existing_repo_url, discord_channel_request, upvote_count, created_at, proposer:users!projects_proposer_id_fkey(name, github_username), project_tags(tags(slug, label))'
    )
    .eq('slug', slug)
    .maybeSingle();

  const project = projectData as unknown as ProjectDetail | null;

  if (!project) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let upvoted = false;
  if (user) {
    const { data: existing } = await supabase
      .from('upvotes')
      .select('project_id')
      .eq('project_id', project.id)
      .eq('user_id', user.id)
      .maybeSingle();
    upvoted = Boolean(existing);
  }

  const { data: commentRows } = await supabase
    .from('comments')
    .select('id, body, is_suggestion, created_at, author:users(name, github_username)')
    .eq('project_id', project.id)
    .order('created_at', { ascending: false });

  const comments = (commentRows ?? []) as unknown as CommentData[];
  const tags = (project.project_tags ?? [])
    .map((row) => row.tags)
    .filter((tag): tag is { slug: string; label: string } => Boolean(tag));

  const progress = Math.min(project.upvote_count, REPO_UPVOTE_THRESHOLD);
  const statusLabel =
    STATUS_LABELS[project.status as ProjectStatus] ?? project.status;
  const proposerName =
    project.proposer?.name ?? project.proposer?.github_username ?? 'build4good';
  const nextPath = `/projects/${project.slug}`;

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-border/70 px-2.5 py-0.5 text-xs text-muted-foreground">
              {statusLabel}
            </span>
            {tags.map((tag) => (
              <TagBadge key={tag.slug} slug={tag.slug} label={tag.label} />
            ))}
          </div>

          <h1 className="mt-4 font-heading text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            {project.title}
          </h1>

          <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
            {project.summary}
          </p>

          {project.body && (
            <div className="mt-8 whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">
              {project.body}
            </div>
          )}

          <section id="comments" className="mt-12 scroll-mt-24">
            <h2 className="flex items-center gap-2 font-heading text-xl font-semibold">
              <MessageSquare className="size-5 text-primary" />
              Discussion
              <span className="text-sm font-normal text-muted-foreground">
                ({comments.length})
              </span>
            </h2>

            <div className="mt-5">
              {user ? (
                <CommentForm projectId={project.id} slug={project.slug} />
              ) : (
                <p className="rounded-xl border border-border/70 bg-card/40 px-4 py-3 text-sm text-muted-foreground">
                  <Link
                    href={`/login?next=${encodeURIComponent(nextPath)}`}
                    className="text-primary hover:underline"
                  >
                    Sign in
                  </Link>{' '}
                  to join the discussion.
                </p>
              )}
            </div>

            <div className="mt-8">
              <CommentList comments={comments} />
            </div>
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-border/70 bg-card/50 p-5">
            <UpvoteButton
              projectId={project.id}
              initialCount={project.upvote_count}
              initialUpvoted={upvoted}
              nextPath={nextPath}
            />

            <div className="mt-4">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{
                    width: `${(progress / REPO_UPVOTE_THRESHOLD) * 100}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {progress}/{REPO_UPVOTE_THRESHOLD} upvotes to open a repo
              </p>
            </div>

            {project.help_needed && project.help_needed.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Help needed
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {project.help_needed.map((item: string) => (
                    <span
                      key={item}
                      className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-secondary-foreground"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {project.existing_repo_url && (
              <a
                href={project.existing_repo_url}
                target="_blank"
                rel="noreferrer"
                className="mt-6 inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
              >
                <ExternalLink className="size-4" />
                Existing repository
              </a>
            )}

            <div className="mt-6 border-t border-border/70 pt-4 text-xs text-muted-foreground">
              <p>
                Proposed by{' '}
                <span className="text-foreground">{proposerName}</span>
              </p>
            </div>

            <div className="mt-4">
              <FlagButton itemType="project" itemId={project.id} />
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}