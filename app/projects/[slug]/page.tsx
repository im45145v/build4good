import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import ProjectHeader from '@/components/project/project-header';
import { Container, PageShell } from '@/components/ui/layout';
import ContinueBanner from '@/components/project/continue-banner';
import type { TeamMember, TeamRole } from '@/components/project/team';
import type { ActivityEntry } from '@/components/project/activity-describe';
import ProjectTabs from '@/components/forum/project-tabs';
import { TAB_IDS, type TabId } from '@/lib/forum/tabs';
import DiscussionTab from '@/components/forum/discussion-tab';
import AboutTab from '@/components/forum/about-tab';
import { AtAGlance, MobileActionBar, ProjectRail, type RailPerson } from '@/components/forum/project-rail';
import type { OpenNeed } from '@/components/forum/needs-rail';
import { NeedsTab, TeamTab, BuildTab, UpdatesTab } from '@/components/build/tabs';
import { AiTab } from '@/components/ai/ai-tab';
import { getDisciplineMaps } from '@/lib/forum/data';
import { computeCoverage } from '@/lib/forum/lens';

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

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
  thread_count: number | null;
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
  const { slug } = await params;
  const sp = await searchParams;
  const tabParam = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const tab: TabId = (TAB_IDS as readonly string[]).includes(tabParam ?? '')
    ? (tabParam as TabId)
    : 'discussion';

  const supabase = await createClient();

  const { data: projectData } = await supabase
    .from('projects')
    .select(
      'id, slug, title, summary, body, status, help_needed, features, tech_stack, existing_repo_url, discord_channel_request, upvote_count, thread_count, created_at, proposer:users!projects_proposer_id_fkey(id, name, github_username, avatar_url), project_tags(tags(slug, label))'
    )
    .eq('slug', slug)
    .maybeSingle();

  const project = projectData as unknown as ProjectDetail | null;
  if (!project) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const needsAbout = tab === 'about';

  const [
    upvoteRes,
    followRes,
    canManageRes,
    canEditRes,
    lensRows,
    needsRes,
    needsCount,
    teamRes,
    updatesCount,
    maps,
    rolesRes,
    activityRes,
  ] = await Promise.all([
    user
      ? supabase.from('upvotes').select('project_id').eq('project_id', project.id).eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    user
      ? supabase.from('project_follows').select('project_id').eq('project_id', project.id).eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    user ? supabase.rpc('can_manage_project', { p_project_id: project.id }) : Promise.resolve({ data: false }),
    user && needsAbout
      ? supabase.rpc('can_edit_factsheet', { p_project_id: project.id })
      : Promise.resolve({ data: false }),
    // Lens coverage: every visible post that declared a lens.
    supabase
      .from('posts')
      .select('lens_discipline_id')
      .eq('project_id', project.id)
      .not('lens_discipline_id', 'is', null)
      .is('hidden_at', null)
      .is('deleted_at', null)
      .limit(2000),
    supabase
      .from('project_needs')
      .select('id, title, discipline_id')
      .eq('project_id', project.id)
      .eq('status', 'open')
      .is('hidden_at', null)
      .order('created_at', { ascending: false })
      .limit(4),
    supabase
      .from('project_needs')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', project.id)
      .eq('status', 'open')
      .is('hidden_at', null),
    supabase
      .from('team_members')
      .select('user_id, user:users!team_members_user_id_fkey(id, name, github_username, avatar_url)', { count: 'exact' })
      .eq('project_id', project.id)
      .is('left_at', null)
      .order('joined_at')
      .limit(6),
    supabase
      .from('project_updates')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', project.id)
      .is('hidden_at', null),
    getDisciplineMaps(),
    needsAbout
      ? supabase
          .from('project_roles')
          .select('role, user:users!project_roles_user_id_fkey(id, name, github_username, avatar_url)')
          .eq('project_id', project.id)
          .order('granted_at')
      : Promise.resolve({ data: [] }),
    needsAbout
      ? supabase
          .from('activity_log')
          .select('id, action, meta, created_at, actor:users!activity_log_actor_id_fkey(name, github_username)')
          .eq('project_id', project.id)
          .order('created_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
  ]);

  const canManage = canManageRes.data === true;
  const canEdit = canEditRes.data === true;
  const upvoted = Boolean(upvoteRes.data);
  const following = Boolean(followRes.data);

  const lensSlugs = ((lensRows.data ?? []) as { lens_discipline_id: number }[]).map((r) =>
    maps.idToSlug.get(r.lens_discipline_id)
  );
  const coverage = computeCoverage(lensSlugs);
  const needs: OpenNeed[] = ((needsRes.data ?? []) as { id: string; title: string; discipline_id: number }[]).map(
    (n) => ({ id: n.id, title: n.title, lens: maps.idToSlug.get(n.discipline_id) ?? null })
  );

  const team = ((teamRes.data ?? []) as unknown as { user: RailPerson | null }[])
    .map((r) => r.user)
    .filter((u): u is RailPerson => Boolean(u));

  const counts: Partial<Record<TabId, number>> = {
    discussion: project.thread_count ?? 0,
    needs: needsCount.count ?? 0,
    team: teamRes.count ?? 0,
    updates: updatesCount.count ?? 0,
  };

  const roles = (rolesRes.data ?? []) as unknown as TeamRole[];
  const activity = (activityRes.data ?? []) as unknown as ActivityEntry[];
  const userNames: Record<string, string> = {};
  for (const r of roles) {
    if (r.user) userNames[r.user.id] = r.user.name ?? r.user.github_username ?? 'someone';
  }
  if (project.proposer)
    userNames[project.proposer.id] = project.proposer.name ?? project.proposer.github_username ?? 'someone';

  const tags = (project.project_tags ?? [])
    .map((row) => row.tags)
    .filter((tag): tag is { slug: string; label: string } => Boolean(tag));

  const nextPath = `/projects/${project.slug}`;
  const archived = project.status === 'archived';
  const tabProps = {
    project: { id: project.id, slug: project.slug, title: project.title, status: project.status },
    userId: user?.id ?? null,
    canManage,
  };

  return (
    <PageShell className="pb-28 lg:pb-24">
      <Container>
      {archived && <ContinueBanner projectId={project.id} signedIn={Boolean(user)} nextPath={nextPath} />}

      <ProjectHeader
        title={project.title}
        summary={project.summary}
        status={project.status}
        createdAt={project.created_at}
        proposer={project.proposer}
        tags={tags}
        lensSlugs={coverage.present.map((p) => p.slug)}
        threadCount={project.thread_count ?? 0}
        upvoteCount={project.upvote_count}
      />

      <div className="layout-rail max-lg:grid-cols-[minmax(0,1fr)]">
        <div className="min-w-0 space-y-4 pt-0">
          <AtAGlance slug={project.slug} coverage={coverage} needs={needs} needsTotal={needsCount.count ?? needs.length} signedIn={Boolean(user)} />
          <ProjectTabs slug={project.slug} active={tab} counts={counts} />

          <div
            role="tabpanel"
            id={`panel-${tab}`}
            aria-labelledby={`tab-${tab}`}
            tabIndex={-1}
            className="pt-6 outline-none"
          >
            {tab === 'discussion' && (
              <DiscussionTab
                project={tabProps.project}
                userId={tabProps.userId}
                searchParams={sp}
                presentLenses={coverage.present.map((p) => p.slug)}
              />
            )}
            {tab === 'needs' && <NeedsTab {...tabProps} />}
            {tab === 'team' && <TeamTab {...tabProps} />}
            {tab === 'build' && <BuildTab {...tabProps} />}
            {tab === 'updates' && <UpdatesTab {...tabProps} />}
            {tab === 'ai' && <AiTab {...tabProps} />}
            {tab === 'about' && (
              <AboutTab
                project={project}
                roles={roles}
                activity={activity}
                userNames={userNames}
                canManage={canManage}
                canEdit={canEdit}
              />
            )}
          </div>
        </div>

        <aside
          aria-label="Idea summary"
          className="hidden lg:sticky lg:top-[8.25rem] lg:block lg:max-h-[calc(100dvh-9.5rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:-mx-1 lg:px-1 lg:pb-6 lg:[mask-image:linear-gradient(to_bottom,#000_calc(100%-1.5rem),transparent)]"
        >
          <ProjectRail
            project={project}
            coverage={coverage}
            needs={needs}
            needsTotal={needsCount.count ?? needs.length}
            team={team}
            teamTotal={teamRes.count ?? team.length}
            upvoted={upvoted}
            following={following}
            signedIn={Boolean(user)}
            nextPath={nextPath}
          />
        </aside>
      </div>

      <MobileActionBar
        project={project}
        upvoted={upvoted}
        following={following}
        signedIn={Boolean(user)}
        nextPath={nextPath}
      />
      </Container>
    </PageShell>
  );
}
