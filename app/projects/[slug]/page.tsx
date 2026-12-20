import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExternalLink, HandHeart, MessageSquare } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import TagBadge from '@/components/tag-badge';
import UpvoteButton from '@/components/upvote-button';
import CommentList, { type CommentData } from '@/components/comment-list';
import CommentForm from '@/components/comment-form';
import FlagButton from '@/components/flag-button';
import MarkdownLite from '@/components/project/markdown-lite';
import { StatusBadge, StatusStepper } from '@/components/project/status';
import ManagePanel from '@/components/project/manage-panel';
import FactSheet from '@/components/project/fact-sheet';
import Team, {
  type TeamMember,
  type TeamRole,
} from '@/components/project/team';
import ActivityTimeline from '@/components/project/activity-timeline';
import type { ActivityEntry } from '@/components/project/activity-describe';
import WebhookSettings from '@/components/project/webhook-settings';
import ContinueBanner from '@/components/project/continue-banner';
import ShareButton from '@/components/project/share-button';

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<{ comment_error?: string }>;

const COMMENT_ERRORS: Record<string, string> = {
  empty: 'Write something before posting.',
  too_long: 'That comment is too long (5000 characters max).',
  rate_limited: 'Slow down — try again later.',
  failed: 'Could not post your comment. Please try again.',
};

type ProjectTagRow = { tags: { slug: string; label: string } | null };

type ProjectDetail = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  body: string | null;
  status: string;
  help_needed: string[] | null;
  features: string[] | null;
  tech_stack: string[] | null;
  existing_repo_url: string | null;
  discord_channel_request: string | null;
  upvote_count: number;
  created_at: string;
  proposer: TeamMember | null;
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
      images: [`/projects/${slug}/opengraph-image`],
    },
    twitter: {
      card: 'summary_large_image',
      title: project.title,
      description: project.summary,
      images: [`/projects/${slug}/opengraph-image`],
    },
  };
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { comment_error: commentErrorKey } = await searchParams;
  const commentError = commentErrorKey
    ? COMMENT_ERRORS[commentErrorKey]
    : undefined;
  const { slug } = await params;
  const supabase = await createClient();

  const { data: projectData } = await supabase
    .from('projects')
    .select(
      'id, slug, title, summary, body, status, help_needed, features, tech_stack, existing_repo_url, discord_channel_request, upvote_count, created_at, proposer:users!projects_proposer_id_fkey(id, name, github_username, avatar_url), project_tags(tags(slug, label))'
    )
    .eq('slug', slug)
    .maybeSingle();

  const project = projectData as unknown as ProjectDetail | null;

  if (!project) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Comments: try with hidden_at (moderation column may not be migrated yet).
  const commentSelect = (hidden: boolean) =>
    supabase
      .from('comments')
      .select(
        `id, body, is_suggestion, created_at, ${hidden ? 'hidden_at, ' : ''}author:users(name, github_username)`
      )
      .eq('project_id', project.id)
      .order('created_at', { ascending: false });

  const [
    upvoteRes,
    canManageRes,
    canEditRes,
    commentsRes,
    rolesRes,
    activityRes,
  ] = await Promise.all([
    user
      ? supabase
          .from('upvotes')
          .select('project_id')
          .eq('project_id', project.id)
          .eq('user_id', user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    user
      ? supabase.rpc('can_manage_project', { p_project_id: project.id })
      : Promise.resolve({ data: false }),
    user
      ? supabase.rpc('can_edit_factsheet', { p_project_id: project.id })
      : Promise.resolve({ data: false }),
    commentSelect(true),
    supabase
      .from('project_roles')
      .select(
        'role, user:users!project_roles_user_id_fkey(id, name, github_username, avatar_url)'
      )
      .eq('project_id', project.id)
      .order('granted_at'),
    supabase
      .from('activity_log')
      .select(
        'id, action, meta, created_at, actor:users!activity_log_actor_id_fkey(name, github_username)'
      )
      .eq('project_id', project.id)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  let commentRows: unknown = commentsRes.data;
  if (commentsRes.error) {
    const fallback = await commentSelect(false);
    commentRows = fallback.data;
  }

  const upvoted = Boolean(upvoteRes.data);
  const canManage = canManageRes.data === true;
  const canEdit = canEditRes.data === true;
  const comments = (commentRows ?? []) as unknown as CommentData[];
  const roles = (rolesRes.data ?? []) as unknown as TeamRole[];
  const activity = (activityRes.data ?? []) as unknown as ActivityEntry[];

  const userNames: Record<string, string> = {};
  for (const r of roles) {
    if (r.user) userNames[r.user.id] = r.user.name ?? r.user.github_username ?? 'someone';
  }
  if (project.proposer)
    userNames[project.proposer.id] =
      project.proposer.name ?? project.proposer.github_username ?? 'someone';

  const tags = (project.project_tags ?? [])
    .map((row) => row.tags)
    .filter((tag): tag is { slug: string; label: string } => Boolean(tag));

  const nextPath = `/projects/${project.slug}`;
  const archived = project.status === 'archived';
  const helpNeeded = project.help_needed ?? [];

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      {archived && (
        <ContinueBanner
          projectId={project.id}
          signedIn={Boolean(user)}
          nextPath={nextPath}
        />
      )}
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={project.status} />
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

          <StatusStepper status={project.status} />

          {project.body && (
            <MarkdownLite
              text={project.body}
              className="mt-8 space-y-3 text-[15px] leading-relaxed text-foreground/90"
            />
          )}

          <FactSheet
            projectId={project.id}
            features={project.features ?? []}
            techStack={project.tech_stack ?? []}
            canEdit={canEdit}
          />

          {canManage && <WebhookSettings projectId={project.id} />}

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
                <>
                {commentError && (
                  <p role="alert" className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
                    {commentError}
                  </p>
                )}
                <CommentForm projectId={project.id} slug={project.slug} />
                </>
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

          <ActivityTimeline entries={activity} userNames={userNames} />
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          {canManage && (
            <ManagePanel projectId={project.id} status={project.status} />
          )}

          <div className="rounded-2xl border border-border/70 bg-card/50 p-5">
            <UpvoteButton
              projectId={project.id}
              initialCount={project.upvote_count}
              initialUpvoted={upvoted}
              nextPath={nextPath}
            />

            {helpNeeded.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Help needed
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {helpNeeded.map((item) => (
                    <span
                      key={item}
                      className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-secondary-foreground"
                    >
                      {item}
                    </span>
                  ))}
                </div>
                <a
                  href="#comments"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary transition-colors hover:bg-primary/20"
                >
                  <HandHeart className="size-4" />
                  Looking for contributors
                </a>
              </div>
            )}

            {project.existing_repo_url && (
              <a
                href={project.existing_repo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
              >
                <ExternalLink className="size-4" />
                Existing repository
              </a>
            )}

            <Team
              projectId={project.id}
              proposer={project.proposer}
              roles={roles}
              canManage={canManage}
            />

            <div className="mt-4 flex items-center justify-between gap-2">
              <ShareButton title={project.title} />
              <FlagButton itemType="project" itemId={project.id} />
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
