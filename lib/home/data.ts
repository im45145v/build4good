// Server-side loaders for the home page. All reads go through RLS / the public
// RPCs created in migrations 0010 and 0014; failures degrade to empty sections.
import type { createClient } from '@/lib/supabase/server';
import type { ProjectCardData } from '@/components/project-card';
import {
  type FeedEvent,
  type IdeaCandidate,
  type NeedMatch,
  type OpenQuestion,
} from '@/lib/home/feed';

type Db = Awaited<ReturnType<typeof createClient>>;

export type HomeStats = {
  ideas: number;
  shipped: number;
  building: number;
  threads: number;
  needs_open: number;
  members: number;
  lenses_active: number;
};
export type LensCount = { slug: string; name: string; members: number };
export type HotThread = {
  thread_id: string;
  project_slug: string;
  title: string;
  type: string;
  reply_count: number;
  last_post_at: string;
  score: number;
};
export type NeedPreview = {
  id: string;
  title: string;
  urgency: string | null;
  est_hours_total: number | null;
  est_hours_week: number | null;
  discipline_id: number;
  projects: { slug: string; title: string } | null;
};

const EMPTY_STATS: HomeStats = { ideas: 0, shipped: 0, building: 0, threads: 0, needs_open: 0, members: 0, lenses_active: 0 };

const CARD_SELECT =
  'id, slug, title, summary, status, upvote_count, featured, help_needed, thread_count, open_needs_count, project_tags(tags(slug, label))';

/**
 * Which lenses have weighed in on each project (visible posts that declared a lens), keyed by
 * project id. Drives the LensRing on idea cards. Failures degrade to an empty map (rings show 0).
 */
export async function loadLensCoverage(db: Db, projectIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const ids = [...new Set(projectIds.filter(Boolean))];
  if (ids.length === 0) return out;
  const [posts, table] = await Promise.all([
    db
      .from('posts')
      .select('project_id, lens_discipline_id')
      .in('project_id', ids)
      .not('lens_discipline_id', 'is', null)
      .is('hidden_at', null)
      .is('deleted_at', null)
      .limit(5000),
    loadDisciplineTable(db),
  ]);
  const slugById = new Map(table.map((d) => [d.id, d.slug]));
  for (const row of (posts.data ?? []) as { project_id: string; lens_discipline_id: number }[]) {
    const slug = slugById.get(row.lens_discipline_id);
    if (!slug || slug === 'general') continue;
    const list = out.get(row.project_id) ?? [];
    if (!list.includes(slug)) list.push(slug);
    out.set(row.project_id, list);
  }
  return out;
}

export async function loadDisciplineTable(db: Db): Promise<{ id: number; slug: string }[]> {
  const { data } = await db.from('disciplines').select('id, slug');
  return (data ?? []) as { id: number; slug: string }[];
}

export async function loadLanding(db: Db) {
  const [stats, lenses, featured, needs, hot, table] = await Promise.all([
    db.rpc('home_stats'),
    db.rpc('lens_counts'),
    db
      .from('projects')
      .select(CARD_SELECT)
      .in('status', ['idea', 'needs-repo', 'active', 'sponsored', 'shipped'])
      .order('featured', { ascending: false })
      .order('upvote_count', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(6),
    db
      .from('project_needs')
      .select('id, title, urgency, est_hours_total, est_hours_week, discipline_id, projects!inner(slug, title)')
      .eq('status', 'open')
      .is('hidden_at', null)
      .order('created_at', { ascending: false })
      .limit(4),
    db.rpc('hot_threads', { p_limit: 5 }),
    loadDisciplineTable(db),
  ]);
  const featuredRows = (featured.data ?? []) as unknown as (ProjectCardData & { id: string })[];
  const coverage = await loadLensCoverage(db, featuredRows.map((p) => p.id));
  return {
    coverage,
    stats: ((stats.data as HomeStats | null) ?? EMPTY_STATS) as HomeStats,
    lenses: ((lenses.data as LensCount[] | null) ?? []) as LensCount[],
    featured: featuredRows,
    needs: (needs.data ?? []) as unknown as NeedPreview[],
    hot: ((hot.data as HotThread[] | null) ?? []) as HotThread[],
    disciplines: table,
  };
}

export async function loadForYou(db: Db, userId: string) {
  const table = await loadDisciplineTable(db);
  const slugById = new Map(table.map((d) => [d.id, d.slug]));

  const [profile, skills, matches, questions, candidates, follows, hot, feed, stats] = await Promise.all([
    db
      .from('users')
      .select('handle, name, headline, availability, availability_hours_week, onboarding_completed_at')
      .eq('id', userId)
      .maybeSingle(),
    db.from('member_skills').select('skills(discipline_id)').eq('user_id', userId),
    db.rpc('match_needs_for_user', { p_limit: 20 }),
    db
      .from('threads')
      .select('id, title, type, projects!inner(slug), thread_wanted_disciplines(discipline_id)')
      .in('type', ['question', 'expert_wanted', 'critique_request'])
      .is('accepted_post_id', null)
      .is('resolved_at', null)
      .is('hidden_at', null)
      .is('deleted_at', null)
      .order('last_post_at', { ascending: false })
      .limit(20),
    db
      .from('projects')
      .select(
        'id, slug, title, summary, status, upvote_count, featured, open_needs_count, thread_count, updated_at, created_at'
      )
      .in('status', ['idea', 'needs-repo', 'active', 'sponsored', 'shipped'])
      .order('updated_at', { ascending: false })
      .limit(40),
    db.from('project_follows').select('project_id').eq('user_id', userId),
    db.rpc('hot_threads', { p_limit: 6 }),
    db.rpc('my_feed', { p_limit: 8, p_scope: 'following' }),
    db.rpc('home_stats'),
  ]);

  const disciplineSlugs = Array.from(
    new Set(
      ((skills.data ?? []) as unknown as { skills: { discipline_id: number } | { discipline_id: number }[] | null }[])
        .flatMap((r) => (Array.isArray(r.skills) ? r.skills : r.skills ? [r.skills] : []))
        .map((s) => slugById.get(s.discipline_id))
        .filter((s): s is string => Boolean(s))
    )
  );

  const openQuestions: OpenQuestion[] = (
    (questions.data ?? []) as unknown as {
      id: string;
      title: string;
      type: string;
      projects: { slug: string } | { slug: string }[] | null;
      thread_wanted_disciplines: { discipline_id: number }[] | null;
    }[]
  ).flatMap((t) => {
    const p = Array.isArray(t.projects) ? t.projects[0] : t.projects;
    if (!p) return [];
    return [
      {
        id: t.id,
        title: t.title,
        type: t.type,
        project_slug: p.slug,
        wanted_discipline_slugs: (t.thread_wanted_disciplines ?? [])
          .map((w) => slugById.get(w.discipline_id))
          .filter((s): s is string => Boolean(s)),
      },
    ];
  });

  const hotThreads = ((hot.data as HotThread[] | null) ?? []) as HotThread[];
  const candidatesTyped = (candidates.data ?? []) as unknown as IdeaCandidate[];
  const hotProjectSlugs = new Set(hotThreads.map((h) => h.project_slug));
  const coverage = await loadLensCoverage(db, candidatesTyped.slice(0, 40).map((c) => c.id));

  return {
    userId,
    coverage,
    profile: profile.data as
      | {
          handle: string | null;
          name: string | null;
          headline: string | null;
          availability: string | null;
          availability_hours_week: number | null;
          onboarding_completed_at: string | null;
        }
      | null,
    disciplineSlugs,
    matches: ((matches.data as NeedMatch[] | null) ?? []) as NeedMatch[],
    openQuestions,
    candidates: candidatesTyped,
    followedIds: new Set(((follows.data ?? []) as { project_id: string }[]).map((f) => f.project_id)),
    hotProjectIds: new Set(candidatesTyped.filter((c) => hotProjectSlugs.has(c.slug)).map((c) => c.id)),
    hot: hotThreads,
    feed: ((feed.data as FeedEvent[] | null) ?? []) as FeedEvent[],
    stats: ((stats.data as HomeStats | null) ?? EMPTY_STATS) as HomeStats,
    disciplines: table,
  };
}
