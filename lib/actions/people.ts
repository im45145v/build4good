'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { UUID_PATTERN } from '@/lib/actions/errors';
import { safeNext } from '@/lib/safe-next';
import { errorCode } from '@/lib/people/flash';
import {
  availabilityFromHours, cleanInterests, cleanLookingFor, MAX_LENSES, MAX_SKILLS, parseLinks, validateHandle,
} from '@/lib/people/profile';
import { DISCIPLINES } from '@/lib/disciplines';

type Supa = Awaited<ReturnType<typeof createClient>>;

async function requireUser(next: string): Promise<{ supabase: Supa; userId: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase, userId: user.id };
}

function back(path: string, key: 'saved' | 'error', code: string): never {
  redirect(`${path}?${key}=${encodeURIComponent(code)}`);
}

const str = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? '').trim().slice(0, max);
const list = (fd: FormData, k: string) => fd.getAll(k).map(String);

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

/**
 * Onboarding wizard submit. Fields: lens (<=2 discipline slugs, first = main lens), skill (skill ids),
 * hours, interest[], handle, headline, ack (professional note), skip.
 */
export async function completeOnboarding(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUser('/welcome');

  if (formData.get('skip')) {
    await supabase.from('users').update({ onboarding_completed_at: new Date().toISOString() }).eq('id', userId);
    revalidatePath('/', 'layout');
    redirect(safeNext(formData.get('next')));
  }

  const lenses = [...new Set(list(formData, 'lens'))].filter((s) => DISCIPLINES.some((d) => d.slug === s));
  if (lenses.length < 1 || lenses.length > MAX_LENSES) back('/welcome', 'error', 'need_lens');

  const skillIds = [...new Set(list(formData, 'skill').map(Number))].filter((n) => Number.isInteger(n) && n > 0);
  if (skillIds.length < 1) back('/welcome', 'error', 'need_skill');
  if (skillIds.length > MAX_SKILLS) back('/welcome', 'error', 'too_many_skills');

  if (lenses.some((s) => DISCIPLINES.find((d) => d.slug === s)?.professional) && !formData.get('ack')) {
    back('/welcome', 'error', 'need_ack');
  }

  const hoursRaw = Number(formData.get('hours'));
  const { availability, hours } = availabilityFromHours(Number.isFinite(hoursRaw) ? hoursRaw : 0);

  // Validate skills belong to the chosen lenses (and keep lens order for the primary-lens tie-break).
  const { data: skillRows } = await supabase
    .from('skills')
    .select('id, discipline:disciplines(slug)')
    .in('id', skillIds);
  const valid = ((skillRows ?? []) as unknown as { id: number; discipline: { slug: string } | null }[]).filter(
    (s) => s.discipline && lenses.includes(s.discipline.slug)
  );
  if (valid.length < 1) back('/welcome', 'error', 'need_skill');

  const update: Record<string, unknown> = {
    availability,
    availability_hours_week: hours,
    onboarding_completed_at: new Date().toISOString(),
  };
  const headline = str(formData, 'headline', 120);
  if (headline) update.headline = headline;

  const handleRaw = str(formData, 'handle', 40);
  if (handleRaw) {
    const { data: current } = await supabase.from('users').select('handle').eq('id', userId).maybeSingle();
    const v = validateHandle(handleRaw);
    if (!v.ok) back('/welcome', 'error', 'handle_invalid');
    if (v.handle !== current?.handle) update.handle = v.handle;
  }

  const { error } = await supabase.from('users').update(update).eq('id', userId);
  if (error) back('/welcome', 'error', error.code === '23505' ? 'handle_taken' : errorCode(error));

  // Insert lens by lens so created_at orders them: the first lens becomes the primary lens.
  for (const lens of lenses) {
    const rows = valid
      .filter((s) => s.discipline!.slug === lens)
      .map((s) => ({ user_id: userId, skill_id: s.id, level: 2 }));
    if (!rows.length) continue;
    const { error: e } = await supabase.from('member_skills').upsert(rows, { onConflict: 'user_id,skill_id', ignoreDuplicates: true });
    if (e) back('/welcome', 'error', errorCode(e));
  }

  // interests arrive with migration 0013; skip quietly if it is not applied yet
  const interests = cleanInterests(list(formData, 'interest'));
  if (interests.length) await supabase.from('users').update({ interests }).eq('id', userId);

  revalidatePath('/', 'layout');
  const next = safeNext(formData.get('next'));
  redirect(next === '/' ? '/?welcome=1' : next);
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/** fields: name, handle, headline, bio, location, timezone, links (one "Label | url" per line), looking_for[] */
export async function saveProfile(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUser('/settings');

  const { links, error: linkError } = parseLinks(String(formData.get('links') ?? ''));
  if (linkError) back('/settings', 'error', 'bad_link');

  const update: Record<string, unknown> = {
    name: str(formData, 'name', 80) || null,
    headline: str(formData, 'headline', 120) || null,
    bio: str(formData, 'bio', 2000) || null,
    location: str(formData, 'location', 80) || null,
    timezone: str(formData, 'timezone', 64) || null,
    links,
    looking_for: cleanLookingFor(list(formData, 'looking_for')),
  };

  const handleRaw = str(formData, 'handle', 40);
  if (handleRaw) {
    const { data: current } = await supabase.from('users').select('handle').eq('id', userId).maybeSingle();
    const v = validateHandle(handleRaw);
    if (!v.ok) back('/settings', 'error', 'handle_invalid');
    if (v.handle !== current?.handle) update.handle = v.handle;
  }

  const { error } = await supabase.from('users').update(update).eq('id', userId);
  if (error) back('/settings', 'error', error.code === '23505' ? 'handle_taken' : errorCode(error));

  revalidatePath('/', 'layout');
  revalidatePath('/people');
  back('/settings', 'saved', 'profile');
}

/** fields: availability, hours, discoverable ('on'), email_digest ('weekly'|'off'), interest[] */
export async function saveAvailability(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUser('/settings');
  const availability = String(formData.get('availability') ?? '');
  if (!['open', 'limited', 'closed'].includes(availability)) back('/settings', 'error', 'invalid');
  const hoursRaw = formData.get('hours');
  const hours = hoursRaw === null || hoursRaw === '' ? null : Number(hoursRaw);
  if (hours !== null && (!Number.isInteger(hours) || hours < 0 || hours > 80)) back('/settings', 'error', 'invalid');

  const { error } = await supabase
    .from('users')
    .update({
      availability,
      availability_hours_week: hours,
      is_discoverable: formData.get('discoverable') === 'on',
      email_digest: formData.get('email_digest') === 'weekly' ? 'weekly' : 'off',
    })
    .eq('id', userId);
  if (error) back('/settings', 'error', errorCode(error));

  // topics are optional (migration 0013)
  if (formData.get('has_interests')) {
    await supabase.from('users').update({ interests: cleanInterests(list(formData, 'interest')) }).eq('id', userId);
  }
  revalidatePath('/people');
  revalidatePath('/', 'layout');
  back('/settings', 'saved', 'availability');
}

/** fields: skill[] (ids), level_<id>, mentor_<id> ('on') */
export async function saveSkills(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUser('/settings');
  const wanted = [...new Set(list(formData, 'skill').map(Number))].filter((n) => Number.isInteger(n) && n > 0);
  if (wanted.length > MAX_SKILLS) back('/settings', 'error', 'too_many_skills');

  const { data: existing } = await supabase.from('member_skills').select('skill_id').eq('user_id', userId);
  const have = new Set(((existing ?? []) as { skill_id: number }[]).map((r) => r.skill_id));

  const toRemove = [...have].filter((id) => !wanted.includes(id));
  if (toRemove.length) {
    const { error } = await supabase.from('member_skills').delete().eq('user_id', userId).in('skill_id', toRemove);
    if (error) back('/settings', 'error', errorCode(error));
  }

  for (const id of wanted) {
    const level = Math.min(4, Math.max(1, Number(formData.get(`level_${id}`)) || 2));
    const mentor = formData.get(`mentor_${id}`) === 'on';
    if (have.has(id)) {
      const { error } = await supabase
        .from('member_skills')
        .update({ level, open_to_mentor: mentor })
        .eq('user_id', userId)
        .eq('skill_id', id);
      if (error) back('/settings', 'error', errorCode(error));
    } else {
      const { error } = await supabase
        .from('member_skills')
        .insert({ user_id: userId, skill_id: id, level, open_to_mentor: mentor });
      if (error) back('/settings', 'error', errorCode(error));
    }
  }
  revalidatePath('/people');
  revalidatePath('/', 'layout');
  back('/settings', 'saved', 'skills');
}

/** fields: label, discipline_id (optional) */
export async function requestSkill(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUser('/settings');
  const label = str(formData, 'label', 60);
  if (label.length < 2) back('/settings', 'error', 'invalid');
  const disciplineId = Number(formData.get('discipline_id'));
  const row: Record<string, unknown> = { user_id: userId, label };
  if (Number.isInteger(disciplineId) && disciplineId > 0) row.discipline_id = disciplineId;
  const { error } = await supabase.from('skill_requests').insert(row);
  if (error) back('/settings', 'error', errorCode(error));
  back('/settings', 'saved', 'skill_requested');
}

// ---------------------------------------------------------------------------
// Endorsements and reports
// ---------------------------------------------------------------------------

async function handleOf(supabase: Supa, userId: string): Promise<string | null> {
  const { data } = await supabase.from('users').select('handle').eq('id', userId).maybeSingle();
  return data?.handle ?? null;
}
const profilePath = (handle: string | null) => (handle ? `/u/${encodeURIComponent(handle)}` : '/people');

/** fields: endorsee_id, discipline_id, note (<= 280) */
export async function endorse(formData: FormData): Promise<void> {
  const endorseeId = String(formData.get('endorsee_id') ?? '');
  const { supabase, userId } = await requireUser('/people');
  if (!UUID_PATTERN.test(endorseeId)) redirect('/people');
  const path = profilePath(await handleOf(supabase, endorseeId));
  if (endorseeId === userId) back(path, 'error', 'self');
  const disciplineId = Number(formData.get('discipline_id'));
  if (!Number.isInteger(disciplineId) || disciplineId < 1) back(path, 'error', 'invalid');

  const { error } = await supabase.from('endorsements').insert({
    endorser_id: userId,
    endorsee_id: endorseeId,
    discipline_id: disciplineId,
    note: str(formData, 'note', 280) || null,
  });
  if (error) back(path, 'error', error.code === '23505' ? 'invalid' : errorCode(error));
  revalidatePath(path);
  back(path, 'saved', 'endorsed');
}

/** fields: endorsement_id, endorsee_id */
export async function withdrawEndorsement(formData: FormData): Promise<void> {
  const id = String(formData.get('endorsement_id') ?? '');
  const endorseeId = String(formData.get('endorsee_id') ?? '');
  const { supabase, userId } = await requireUser('/people');
  const path = profilePath(UUID_PATTERN.test(endorseeId) ? await handleOf(supabase, endorseeId) : null);
  if (!UUID_PATTERN.test(id)) back(path, 'error', 'invalid');
  const { error } = await supabase.from('endorsements').delete().eq('id', id).eq('endorser_id', userId);
  if (error) back(path, 'error', errorCode(error));
  revalidatePath(path);
  back(path, 'saved', 'endorsement_removed');
}

const REPORT_CATEGORIES = [
  'spam', 'harassment', 'misinformation', 'unsafe_advice', 'false_credentials', 'impersonation', 'privacy', 'other',
];

/** Report a member (flags.item_type = 'user'). fields: user_id, category, reason */
export async function reportUser(formData: FormData): Promise<void> {
  const targetId = String(formData.get('user_id') ?? '');
  const { supabase, userId } = await requireUser('/people');
  if (!UUID_PATTERN.test(targetId)) redirect('/people');
  const path = profilePath(await handleOf(supabase, targetId));
  if (targetId === userId) back(path, 'error', 'self');
  const category = REPORT_CATEGORIES.includes(String(formData.get('category'))) ? String(formData.get('category')) : 'other';
  const reason = str(formData, 'reason', 500) || 'Needs moderator review';

  const { error } = await supabase
    .from('flags')
    .insert({ item_type: 'user', item_id: targetId, user_id: userId, reason, category });
  if (error) {
    if (error.code === '23505') back(path, 'saved', 'reported'); // already reported: same friendly outcome
    back(path, 'error', errorCode(error));
  }
  back(path, 'saved', 'reported');
}

// ---------------------------------------------------------------------------
// Professional attestations (self-declared; admin verifies)
// ---------------------------------------------------------------------------

const CREDENTIAL_TYPES = ['licence', 'degree', 'certification', 'employment', 'membership', 'other'];

/** fields: discipline_id, credential_type, title, issuer, jurisdiction, year_obtained, expires_on, ack */
export async function declareCredential(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUser('/settings');
  if (!formData.get('ack')) back('/settings', 'error', 'need_ack');
  const disciplineId = Number(formData.get('discipline_id'));
  const type = String(formData.get('credential_type') ?? '');
  const title = str(formData, 'title', 120);
  if (!Number.isInteger(disciplineId) || !CREDENTIAL_TYPES.includes(type) || title.length < 2) back('/settings', 'error', 'invalid');

  const { data: version } = await supabase.rpc('current_disclaimer_version', { p_kind: 'attestation' });
  if (!version) back('/settings', 'error', 'generic');

  const year = Number(formData.get('year_obtained'));
  const expires = str(formData, 'expires_on', 10);
  const { error } = await supabase.from('attestations').insert({
    user_id: userId,
    discipline_id: disciplineId,
    credential_type: type,
    title,
    issuer: str(formData, 'issuer', 120) || null,
    jurisdiction: str(formData, 'jurisdiction', 80) || null,
    year_obtained: Number.isInteger(year) && year >= 1950 && year <= 2100 ? year : null,
    expires_on: /^\d{4}-\d{2}-\d{2}$/.test(expires) ? expires : null,
    disclaimer_version: version as string,
  });
  if (error) back('/settings', 'error', errorCode(error));
  revalidatePath('/settings');
  back('/settings', 'saved', 'credential');
}

/** fields: attestation_id, evidence_url, credential_ref */
export async function requestVerification(formData: FormData): Promise<void> {
  const { supabase } = await requireUser('/settings');
  const id = String(formData.get('attestation_id') ?? '');
  if (!UUID_PATTERN.test(id)) back('/settings', 'error', 'invalid');
  const evidence = str(formData, 'evidence_url', 500);
  if (evidence && !/^https?:\/\/[^\s]+$/i.test(evidence)) back('/settings', 'error', 'bad_link');
  const { error } = await supabase.rpc('request_attestation_verification', {
    p_attestation_id: id,
    p_evidence_url: evidence,
    p_credential_ref: str(formData, 'credential_ref', 120) || null,
  });
  if (error) back('/settings', 'error', errorCode(error));
  revalidatePath('/settings');
  back('/settings', 'saved', 'verification');
}

/** fields: attestation_id */
export async function removeCredential(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUser('/settings');
  const id = String(formData.get('attestation_id') ?? '');
  if (!UUID_PATTERN.test(id)) back('/settings', 'error', 'invalid');
  const { error } = await supabase.from('attestations').delete().eq('id', id).eq('user_id', userId);
  if (error) back('/settings', 'error', errorCode(error));
  revalidatePath('/settings');
  back('/settings', 'saved', 'credential_removed');
}
