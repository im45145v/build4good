import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { DISCIPLINES } from '@/lib/disciplines';

type Supa = Awaited<ReturnType<typeof createClient>>;

export type DisciplineMaps = {
  idToSlug: Map<number, string>;
  slugToId: Map<string, number>;
};

/** discipline id <-> slug (ids are identity columns, so read them once per request). */
export const getDisciplineMaps = cache(async (): Promise<DisciplineMaps> => {
  const supabase = await createClient();
  const { data } = await supabase.from('disciplines').select('id, slug');
  const idToSlug = new Map<number, string>();
  const slugToId = new Map<string, number>();
  for (const r of (data ?? []) as { id: number; slug: string }[]) {
    idToSlug.set(r.id, r.slug);
    slugToId.set(r.slug, r.id);
  }
  return { idToSlug, slugToId };
});

export const ALL_LENS_SLUGS: readonly string[] = DISCIPLINES.map((d) => d.slug);

/** The lens a signed-in member most likely speaks from: their highest-level skill's discipline. */
export async function getPrimaryLensSlug(supabase: Supa, userId: string): Promise<string | null> {
  const { data } = await supabase
    .from('member_skills')
    .select('level, skills(discipline_id)')
    .eq('user_id', userId)
    .order('level', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const skills = data.skills as unknown as { discipline_id: number } | { discipline_id: number }[] | null;
  const id = Array.isArray(skills) ? skills[0]?.discipline_id : skills?.discipline_id;
  if (id == null) return null;
  const { idToSlug } = await getDisciplineMaps();
  return idToSlug.get(id) ?? null;
}

/** The current professional-advice disclaimer text (versioned in the database). */
export async function getAdviceDisclaimer(supabase: Supa): Promise<{ version: string; body: string } | null> {
  const { data } = await supabase
    .from('disclaimers')
    .select('version, body')
    .eq('kind', 'advice')
    .eq('is_current', true)
    .maybeSingle();
  return (data as { version: string; body: string } | null) ?? null;
}

export const FALLBACK_DISCLAIMER =
  'Share as a peer. This is general input, not formal advice. Verify with a qualified, locally licensed professional before relying on it.';

export const PERSON_SELECT = 'id, name, github_username, avatar_url, handle, headline';
