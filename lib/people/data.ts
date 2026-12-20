// Server-side loaders shared by /people, profiles and the dashboard. Keep queries narrow:
// users.email and `select *` are not available to client roles (migration 0009).
import type { SupabaseClient } from '@supabase/supabase-js';
import { primaryLens } from './profile';
import type { PersonCardData } from '@/components/people/person-card';

export const PUBLIC_USER_COLS =
  'id, name, handle, github_username, avatar_url, headline, availability, availability_hours_week, created_at';

export type SkillRow = {
  user_id: string;
  level: number;
  open_to_mentor: boolean;
  created_at: string;
  skill: { id: number; slug: string; label: string; discipline: { slug: string; label: string } | null } | null;
};

export async function loadSkillsFor(supabase: SupabaseClient, userIds: string[]): Promise<Map<string, SkillRow[]>> {
  const map = new Map<string, SkillRow[]>();
  if (!userIds.length) return map;
  const { data } = await supabase
    .from('member_skills')
    .select('user_id, level, open_to_mentor, created_at, skill:skills(id, slug, label, discipline:disciplines(slug, label))')
    .in('user_id', userIds)
    .order('level', { ascending: false });
  for (const r of (data ?? []) as unknown as SkillRow[]) {
    if (!r.skill) continue;
    const arr = map.get(r.user_id) ?? [];
    arr.push(r);
    map.set(r.user_id, arr);
  }
  return map;
}

/** Lenses ordered primary-first, de-duplicated. */
export function lensesOf(rows: SkillRow[]): { slug: string; label: string }[] {
  const primary = primaryLens(
    rows.filter((r) => r.skill?.discipline).map((r) => ({ discipline_slug: r.skill!.discipline!.slug, created_at: r.created_at }))
  );
  const seen = new Map<string, string>();
  for (const r of rows) {
    const d = r.skill?.discipline;
    if (d && !seen.has(d.slug)) seen.set(d.slug, d.label);
  }
  const out = [...seen].map(([slug, label]) => ({ slug, label }));
  out.sort((a, b) => (a.slug === primary ? -1 : b.slug === primary ? 1 : 0));
  return out;
}

/** interests live in 0013; tolerate the migration not being applied yet. */
export async function loadInterests(supabase: SupabaseClient, userIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (!userIds.length) return map;
  const { data, error } = await supabase.from('users').select('id, interests').in('id', userIds);
  if (error) return map;
  for (const r of (data ?? []) as { id: string; interests: string[] | null }[]) map.set(r.id, r.interests ?? []);
  return map;
}

export function toCard(
  u: {
    id: string; name: string | null; handle: string | null; github_username?: string | null; avatar_url: string | null;
    headline: string | null; availability: string; availability_hours_week: number | null;
  },
  skills: SkillRow[] | undefined,
  interests: string[] | undefined
): PersonCardData {
  const rows = skills ?? [];
  return {
    ...u,
    lenses: lensesOf(rows),
    skills: rows.map((r) => r.skill!.label),
    interests,
  };
}

/** Which lenses have posted on each idea (drives the LensRing on cards). Quietly empty on error. */
export async function loadIdeaLenses(supabase: SupabaseClient, projectIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (!projectIds.length) return map;
  const [discRes, postRes] = await Promise.all([
    supabase.from('disciplines').select('id, slug'),
    supabase.from('posts').select('project_id, lens_discipline_id').in('project_id', projectIds).not('lens_discipline_id', 'is', null),
  ]);
  if (discRes.error || postRes.error) return map;
  const slugOf = new Map(((discRes.data ?? []) as { id: number; slug: string }[]).map((d) => [d.id, d.slug]));
  for (const r of (postRes.data ?? []) as { project_id: string; lens_discipline_id: number }[]) {
    const s = slugOf.get(r.lens_discipline_id);
    if (!s) continue;
    const arr = map.get(r.project_id) ?? [];
    if (!arr.includes(s)) arr.push(s);
    map.set(r.project_id, arr);
  }
  return map;
}
