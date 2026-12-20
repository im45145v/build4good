// Pure ranking / selection helpers for the personalised home feed.
import { DISCIPLINES, getDiscipline } from '@/lib/disciplines';

export type IdeaCandidate = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  status: string;
  upvote_count: number;
  featured: boolean;
  open_needs_count: number;
  thread_count: number;
  updated_at: string;
  created_at: string;
};

export type NeedMatch = {
  need_id: string;
  project_id: string;
  project_slug: string;
  title: string;
  discipline_id: number;
  score: number; // 0..100
  matched_skills: string[];
  urgency: string | null;
  est_hours_week: number | null;
};

export type RankedIdea = IdeaCandidate & { score: number; reason: string; following: boolean };

const DAY = 86_400_000;

/**
 * Ranking: need-match score (0..100 -> 0..6) + engagement (log upvotes, threads)
 * + featured + freshness decay. People already following an idea still see it
 * (badged), but unseen ideas get a small boost so the feed is not an echo chamber.
 */
export function rankIdeas(
  ideas: IdeaCandidate[],
  opts: {
    matches?: NeedMatch[];
    followedIds?: Set<string>;
    hotProjectIds?: Set<string>;
    now?: number;
  } = {}
): RankedIdea[] {
  const now = opts.now ?? Date.now();
  const best = new Map<string, NeedMatch>();
  for (const m of opts.matches ?? []) {
    const cur = best.get(m.project_id);
    if (!cur || m.score > cur.score) best.set(m.project_id, m);
  }
  const followed = opts.followedIds ?? new Set<string>();
  const hot = opts.hotProjectIds ?? new Set<string>();

  return ideas
    .filter((i) => !['archived', 'paused'].includes(i.status))
    .map((i) => {
      const m = best.get(i.id);
      const ageDays = Math.max(0, (now - new Date(i.updated_at).getTime()) / DAY);
      const isFollowing = followed.has(i.id);
      let score = 0;
      if (m) score += (m.score / 100) * 6;
      score += Math.log2(i.upvote_count + 1) * 0.6;
      score += Math.min(i.thread_count, 10) * 0.1;
      if (i.featured) score += 0.8;
      if (hot.has(i.id)) score += 1.2;
      if (!isFollowing) score += 0.4;
      score += 2 / (1 + ageDays / 7);
      let reason = '';
      if (m) {
        const what = m.matched_skills.slice(0, 2).join(' and ');
        reason = what ? `Needs your ${what}` : `Has an open need that fits you`;
      } else if (hot.has(i.id)) reason = 'Active conversation right now';
      else if (i.featured) reason = 'Featured by the community';
      else if (i.open_needs_count > 0) reason = `${i.open_needs_count} open ${i.open_needs_count === 1 ? 'need' : 'needs'}`;
      return { ...i, score, reason, following: isFollowing };
    })
    .sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
}

// ---------------------------------------------------------------------------
// "Your first 10 minutes": exactly three actionable items
// ---------------------------------------------------------------------------

export type FirstItem = {
  kind: 'need' | 'thread' | 'idea' | 'profile' | 'post-idea' | 'explore';
  title: string;
  detail: string;
  href: string;
  cta: string;
  minutes: number;
};

export type OpenQuestion = {
  id: string;
  title: string;
  project_slug: string;
  wanted_discipline_slugs: string[];
  type: string;
};

export type FirstTenInput = {
  hasProfile: boolean;
  disciplineSlugs: string[];
  hoursPerWeek?: number | null;
  needs: NeedMatch[];
  questions: OpenQuestion[];
  ideas: RankedIdea[];
};

function needMinutes(n: NeedMatch): number {
  if (n.est_hours_week == null) return 30;
  return Math.max(10, Math.min(60, n.est_hours_week * 15));
}

/** Always returns exactly 3 items; falls back to generic starters when data is thin. */
export function pickFirstTenMinutes(input: FirstTenInput): FirstItem[] {
  const out: FirstItem[] = [];

  const need = [...input.needs].sort((a, b) => b.score - a.score)[0];
  if (need) {
    const skills = need.matched_skills.slice(0, 2).join(', ');
    out.push({
      kind: 'need',
      title: need.title,
      detail: skills ? `Fits your skills: ${skills}.` : 'A small ask that fits what you do.',
      href: `/projects/${encodeURIComponent(need.project_slug)}?tab=needs&need=${need.need_id}`,
      cta: 'See the ask',
      minutes: needMinutes(need),
    });
  }

  const mine = new Set(input.disciplineSlugs);
  const question =
    input.questions.find((q) => q.wanted_discipline_slugs.some((s) => mine.has(s))) ??
    input.questions.find((q) => q.wanted_discipline_slugs.length === 0) ??
    input.questions[0];
  if (question) {
    const lens = question.wanted_discipline_slugs.find((s) => mine.has(s));
    out.push({
      kind: 'thread',
      title: question.title,
      detail: lens
        ? `Waiting for a ${getDiscipline(lens).short} lens. Share a peer view in a few sentences.`
        : 'An open question. Share what you know from your angle.',
      href: `/projects/${encodeURIComponent(question.project_slug)}/t/${question.id}`,
      cta: 'Add your lens',
      minutes: 10,
    });
  }

  const idea = input.ideas.find((i) => !i.following);
  if (idea) {
    out.push({
      kind: 'idea',
      title: idea.title,
      detail: idea.reason || 'Follow it to see updates in your feed.',
      href: `/projects/${encodeURIComponent(idea.slug)}`,
      cta: 'Read and follow',
      minutes: 5,
    });
  }

  // graceful fallbacks, in priority order, until we have exactly three
  const fallbacks: FirstItem[] = [
    input.hasProfile
      ? { kind: 'explore', title: 'Browse ideas that need a hand', detail: 'Filter the directory to ideas asking for help.', href: '/?view=all&help=1', cta: 'Browse', minutes: 5 }
      : { kind: 'profile', title: 'Tell us your lens and your time', detail: 'Pick what you do and how much time you have. We use it to match you, nothing else.', href: '/welcome', cta: 'Set up my profile', minutes: 3 },
    { kind: 'explore', title: 'See what people need right now', detail: 'The needs board lists small asks by lens and size.', href: '/needs', cta: 'Open the needs board', minutes: 5 },
    { kind: 'post-idea', title: 'Post an idea or a problem', detail: 'Describe what you want to exist. People with other lenses will weigh in.', href: '/projects/new', cta: 'Post an idea', minutes: 10 },
    { kind: 'explore', title: 'Meet the people here', detail: 'Find someone with the skill your idea needs.', href: '/people', cta: 'Find people', minutes: 5 },
  ];
  for (const f of fallbacks) {
    if (out.length >= 3) break;
    if (!out.some((o) => o.href === f.href)) out.push(f);
  }
  return out.slice(0, 3);
}

// ---------------------------------------------------------------------------
// Feed events
// ---------------------------------------------------------------------------

export type FeedEvent = {
  id: string;
  created_at: string;
  action: string;
  project_slug: string;
  project_title: string;
  thread_id: string | null;
  thread_title: string | null;
  need_id: string | null;
  need_title: string | null;
  need_discipline_id: number | null;
  update_title: string | null;
  meta: Record<string, unknown> | null;
};

export function describeFeedEvent(e: FeedEvent): { text: string; href: string } {
  const idea = `/projects/${encodeURIComponent(e.project_slug)}`;
  switch (e.action) {
    case 'thread_created':
      return { text: `New thread in ${e.project_title}: ${e.thread_title ?? 'untitled'}`, href: e.thread_id ? `${idea}/t/${e.thread_id}` : idea };
    case 'answer_accepted':
      return { text: `An answer was accepted in ${e.project_title}: ${e.thread_title ?? ''}`.trim(), href: e.thread_id ? `${idea}/t/${e.thread_id}` : idea };
    case 'need_posted':
      return { text: `${e.project_title} is asking for help: ${e.need_title ?? 'a new need'}`, href: `${idea}?tab=needs${e.need_id ? `&need=${e.need_id}` : ''}` };
    case 'update_posted':
      return { text: `Update from ${e.project_title}: ${e.update_title ?? 'new update'}`, href: `${idea}?tab=updates` };
    case 'offer_accepted':
      return { text: `Someone joined the team of ${e.project_title}`, href: `${idea}?tab=team` };
    case 'milestone_done':
      return { text: `${e.project_title} reached a milestone`, href: `${idea}?tab=build` };
    case 'status_changed': {
      const to = String((e.meta as { new_status?: string } | null)?.new_status ?? '').replace('-', ' ');
      return { text: `${e.project_title} moved to ${to || 'a new stage'}`, href: idea };
    }
    case 'auto_promoted':
      return { text: `${e.project_title} gathered enough support to start building`, href: idea };
    case 'project_created':
      return { text: `New idea: ${e.project_title}`, href: idea };
    default:
      return { text: e.project_title, href: idea };
  }
}

export function disciplineSlugById(id: number | null | undefined, table: { id: number; slug: string }[]): string | null {
  if (id == null) return null;
  return table.find((d) => d.id === id)?.slug ?? null;
}

export const LENS_SLUGS = DISCIPLINES.map((d) => d.slug);
