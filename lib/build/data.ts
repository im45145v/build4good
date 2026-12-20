import 'server-only';
import { getDiscipline } from '@/lib/disciplines';
import type { Db } from '@/lib/build/server';
import type { NeedView, OfferView, PersonView, SkillOption } from '@/lib/build/types';
import {
  decodeOfferMessage,
  effectiveNeedStatus,
  fitsLens,
  fitsTime,
  type Viewer,
} from '@/lib/build/needs';

export const PERSON_COLS = 'id, name, handle, github_username, avatar_url';
export const NEED_COLS =
  'id, project_id, title, description, discipline_id, est_hours_week, est_hours_total, duration_weeks, urgency, slots, filled_count, offer_count, status, thread_id, expires_at, created_at, need_skills(is_required, skills(slug, label))';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export type DisciplineMaps = {
  byId: Map<number, string>;
  bySlug: Map<string, number>;
};

export async function loadDisciplineMaps(supabase: Db): Promise<DisciplineMaps> {
  const { data } = await supabase.from('disciplines').select('id, slug');
  const byId = new Map<number, string>();
  const bySlug = new Map<string, number>();
  for (const d of (data ?? []) as Row[]) {
    byId.set(d.id, d.slug);
    bySlug.set(d.slug, d.id);
  }
  return { byId, bySlug };
}

export async function loadSkillOptions(supabase: Db, maps: DisciplineMaps): Promise<SkillOption[]> {
  const { data } = await supabase
    .from('skills')
    .select('slug, label, discipline_id')
    .eq('is_curated', true)
    .order('label')
    .limit(500);
  return ((data ?? []) as Row[]).map((s) => ({
    slug: s.slug,
    label: s.label,
    disciplineSlug: maps.byId.get(s.discipline_id) ?? 'general',
  }));
}

/** The viewer's availability + lenses, used for "fits you" badges. null when signed out. */
export async function loadViewer(supabase: Db, userId: string | null): Promise<Viewer | null> {
  if (!userId) return null;
  const [{ data: u }, { data: ms }] = await Promise.all([
    supabase.from('users').select('availability, availability_hours_week').eq('id', userId).maybeSingle(),
    supabase.from('member_skills').select('skills(slug, discipline_id)').eq('user_id', userId).limit(100),
  ]);
  const rows = (ms ?? []) as Row[];
  const ids = new Set<number>();
  const slugs: string[] = [];
  for (const r of rows) {
    const s = Array.isArray(r.skills) ? r.skills[0] : r.skills;
    if (s?.discipline_id) ids.add(s.discipline_id);
    if (s?.slug) slugs.push(s.slug);
  }
  return {
    availability: (u as Row | null)?.availability ?? null,
    availability_hours_week: (u as Row | null)?.availability_hours_week ?? null,
    disciplineIds: [...ids],
    skillSlugs: slugs,
  };
}

export function whyYou(
  need: { discipline_id: number; est_hours_week: number | null },
  disciplineSlug: string,
  skillLabelsBySlug: { slug: string; label: string }[],
  viewer: Viewer | null
): string | null {
  if (!viewer) return null;
  const parts: string[] = [];
  const matched = skillLabelsBySlug.filter((s) => viewer.skillSlugs?.includes(s.slug)).map((s) => s.label);
  if (fitsLens(need, viewer)) parts.push(`you work in ${getDiscipline(disciplineSlug).short}`);
  if (matched.length) parts.push(`you list ${matched.slice(0, 2).join(' and ')}`);
  if (fitsTime(need, viewer) && viewer.availability_hours_week) {
    parts.push(`you have about ${viewer.availability_hours_week} hrs a week`);
  }
  return parts.length ? `Because ${parts.join(', ')}.` : null;
}

export function toPerson(row: Row | Row[] | null | undefined): PersonView | null {
  const r = Array.isArray(row) ? row[0] : row;
  if (!r) return null;
  return {
    id: r.id,
    name: r.name ?? null,
    handle: r.handle ?? null,
    github_username: r.github_username ?? null,
    avatar_url: r.avatar_url ?? null,
  };
}

export function toOffer(r: Row): OfferView {
  const d = decodeOfferMessage(r.message ?? '');
  return {
    id: r.id,
    user: toPerson(r.user),
    note: d.note,
    gentle: d.gentle,
    window: d.window,
    hours: r.hours_per_week ?? null,
    status: r.status,
    created_at: r.created_at,
  };
}

export function toNeed(
  r: Row,
  maps: DisciplineMaps,
  viewer: Viewer | null,
  extra: { thread?: { id: string; title: string } | null; myOffer?: NeedView['myOffer']; offers?: OfferView[] } = {}
): NeedView {
  const slug = maps.byId.get(r.discipline_id) ?? 'general';
  const skills = ((r.need_skills ?? []) as Row[])
    .map((ns) => {
      const s = Array.isArray(ns.skills) ? ns.skills[0] : ns.skills;
      return s ? { slug: s.slug as string, label: s.label as string, required: !!ns.is_required } : null;
    })
    .filter((s): s is { slug: string; label: string; required: boolean } => !!s);
  const need = {
    discipline_id: r.discipline_id as number,
    est_hours_week: (r.est_hours_week ?? null) as number | null,
  };
  return {
    id: r.id,
    title: r.title,
    description: r.description ?? '',
    disciplineId: r.discipline_id,
    disciplineSlug: slug,
    est_hours_week: r.est_hours_week ?? null,
    est_hours_total: r.est_hours_total ?? null,
    duration_weeks: r.duration_weeks ?? null,
    urgency: r.urgency ?? 'normal',
    slots: r.slots,
    filled_count: r.filled_count,
    offer_count: r.offer_count,
    status: effectiveNeedStatus(r.status, r.expires_at),
    expires_at: r.expires_at ?? null,
    created_at: r.created_at,
    thread: extra.thread ?? null,
    skills,
    myOffer: extra.myOffer ?? null,
    offers: extra.offers ?? [],
    fitsLens: fitsLens(need, viewer),
    fitsTime: fitsTime(need, viewer),
    why: whyYou(need, slug, skills, viewer),
  };
}

const STATUS_RANK = { open: 0, filled: 1, closed: 2 } as const;

/** All needs of one idea as view models, with the viewer's offer and (managers) every offer. */
export async function loadProjectNeeds(
  supabase: Db,
  opts: { projectId: string; userId: string | null; canManage: boolean; viewer: Viewer | null; maps: DisciplineMaps }
): Promise<NeedView[]> {
  const { data } = await supabase
    .from('project_needs')
    .select(NEED_COLS)
    .eq('project_id', opts.projectId)
    .order('created_at', { ascending: false })
    .limit(60);
  const rows = (data ?? []) as Row[];
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id as string);
  const threadIds = [...new Set(rows.map((r) => r.thread_id).filter(Boolean))] as string[];

  const [threads, mine, all] = await Promise.all([
    threadIds.length
      ? supabase.from('threads').select('id, title').in('id', threadIds)
      : Promise.resolve({ data: [] as Row[] }),
    opts.userId
      ? supabase
          .from('offers')
          .select('id, need_id, status, message, created_at')
          .eq('user_id', opts.userId)
          .in('need_id', ids)
          .in('status', ['pending', 'accepted'])
      : Promise.resolve({ data: [] as Row[] }),
    opts.canManage
      ? supabase
          .from('offers')
          .select(`id, need_id, message, hours_per_week, status, created_at, user:users!offers_user_id_fkey(${PERSON_COLS})`)
          .in('need_id', ids)
          .order('created_at', { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [] as Row[] }),
  ]);

  const threadById = new Map(((threads.data ?? []) as Row[]).map((t) => [t.id as string, { id: t.id as string, title: t.title as string }]));
  const mineByNeed = new Map(
    ((mine.data ?? []) as Row[]).map((o) => [
      o.need_id as string,
      { id: o.id as string, status: o.status as string, window: decodeOfferMessage(o.message ?? '').window, created_at: o.created_at as string },
    ])
  );
  const offersByNeed = new Map<string, OfferView[]>();
  for (const o of (all.data ?? []) as Row[]) {
    offersByNeed.set(o.need_id, [...(offersByNeed.get(o.need_id) ?? []), toOffer(o)]);
  }

  return rows
    .map((r) =>
      toNeed(r, opts.maps, opts.viewer, {
        thread: r.thread_id ? (threadById.get(r.thread_id) ?? null) : null,
        myOffer: mineByNeed.get(r.id) ?? null,
        offers: offersByNeed.get(r.id) ?? [],
      })
    )
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || (a.created_at < b.created_at ? 1 : -1));
}
