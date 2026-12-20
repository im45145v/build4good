'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { UUID_PATTERN } from '@/lib/actions/errors';
import { isItemType, sanctionDays } from '@/lib/people/moderation';
import { slugify } from '@/lib/tags';

type Supa = Awaited<ReturnType<typeof createClient>>;

/**
 * Moderators and admins (migration 0009: is_moderator() includes admins).
 * Admin-only RPCs (verify_attestation, admin_set_user_standing, projects hiding...) are still enforced by
 * the database; `requireAdmin` just fails fast.
 */
async function requireStaff(next = '/admin/flags'): Promise<{ supabase: Supa; userId: string; isAdmin: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const { data: profile } = await supabase.from('users').select('is_admin, is_moderator').eq('id', user.id).single();
  if (!profile?.is_admin && !profile?.is_moderator) redirect('/');
  return { supabase, userId: user.id, isAdmin: Boolean(profile?.is_admin) };
}

async function requireAdmin(next: string) {
  const ctx = await requireStaff(next);
  if (!ctx.isAdmin) redirect('/admin/flags');
  return ctx;
}

const str = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? '').trim().slice(0, max);

function revalidateAll() {
  for (const p of ['/admin/flags', '/admin/hidden', '/admin/log', '/admin/sanctions', '/admin/users', '/admin/verification', '/admin/trust', '/admin/skills', '/']) {
    revalidatePath(p);
  }
}

async function revalidateProject(supabase: Supa, itemType: string, itemId: string) {
  let projectId: string | null = null;
  if (itemType === 'project') projectId = itemId;
  else {
    const table: Record<string, string> = { comment: 'comments', thread: 'threads', post: 'posts', need: 'project_needs', update: 'project_updates', task: 'tasks' };
    if (table[itemType]) {
      const { data } = await supabase.from(table[itemType]).select('project_id').eq('id', itemId).maybeSingle();
      projectId = (data as { project_id?: string } | null)?.project_id ?? null;
    }
  }
  if (projectId) {
    const { data } = await supabase.from('projects').select('slug').eq('id', projectId).maybeSingle();
    if (data?.slug) revalidatePath(`/projects/${data.slug}`);
  }
}

/** Flash for the admin console: ?done=1 or ?error=... (static codes). */
function backTo(path: string, ok: boolean, code = 'failed'): never {
  redirect(`${path}?${ok ? 'done=1' : `error=${code}`}`);
}

/** fields: item_type, item_id, hide ('true'|'false'), reason */
export async function moderateItem(formData: FormData): Promise<void> {
  const { supabase } = await requireStaff();
  const itemType = String(formData.get('item_type') ?? '');
  const itemId = String(formData.get('item_id') ?? '');
  const hide = String(formData.get('hide') ?? '') === 'true';
  const reason = str(formData, 'reason', 500);
  if (!isItemType(itemType) || !UUID_PATTERN.test(itemId)) return;

  const { error } = await supabase.rpc('moderate_item', {
    p_item_type: itemType,
    p_item_id: itemId,
    p_hide: hide,
    p_reason: reason || null,
  });
  if (error) console.error('[build4good] moderate_item failed:', error.code, error.message);

  revalidateAll();
  await revalidateProject(supabase, itemType, itemId);
}

/** fields: flag_id, resolution ('dismissed'|'actioned') */
export async function resolveFlag(formData: FormData): Promise<void> {
  const { supabase } = await requireStaff();
  const flagId = String(formData.get('flag_id') ?? '');
  const resolution = String(formData.get('resolution') ?? '');
  if (!UUID_PATTERN.test(flagId) || (resolution !== 'dismissed' && resolution !== 'actioned')) return;

  const { data: flag } = await supabase.from('flags').select('item_type, item_id').eq('id', flagId).maybeSingle();
  const { error } = await supabase.rpc('resolve_flag', { p_flag_id: flagId, p_resolution: resolution });
  if (error) console.error('[build4good] resolve_flag failed:', error.code, error.message);

  revalidateAll();
  if (flag) await revalidateProject(supabase, flag.item_type, flag.item_id);
}

/** Close every open flag on an item (the queue shows one row per item). fields: item_type, item_id, resolution */
export async function resolveItemFlags(formData: FormData): Promise<void> {
  const { supabase } = await requireStaff();
  const itemType = String(formData.get('item_type') ?? '');
  const itemId = String(formData.get('item_id') ?? '');
  const resolution = String(formData.get('resolution') ?? '');
  if (!UUID_PATTERN.test(itemId) || (resolution !== 'dismissed' && resolution !== 'actioned')) return;
  const { data } = await supabase.from('flags').select('id').eq('item_type', itemType).eq('item_id', itemId).eq('status', 'open');
  for (const f of (data ?? []) as { id: string }[]) {
    const { error } = await supabase.rpc('resolve_flag', { p_flag_id: f.id, p_resolution: resolution });
    if (error) console.error('[build4good] resolve_flag failed:', error.code, error.message);
  }
  revalidateAll();
}

// ---------------------------------------------------------------------------
// Sanctions (moderators)
// ---------------------------------------------------------------------------

/** fields: user_id, kind ('warning'|'mute'|'suspend'), duration ('1'|'3'|'7'|'30'|'forever'), reason, back */
export async function sanctionUser(formData: FormData): Promise<void> {
  const { supabase } = await requireStaff('/admin/sanctions');
  const userId = String(formData.get('user_id') ?? '');
  const kind = String(formData.get('kind') ?? '');
  const days = sanctionDays(kind, String(formData.get('duration') ?? ''));
  const reason = str(formData, 'reason', 1000);
  const path = safeAdminPath(formData.get('back')) ?? '/admin/sanctions';
  if (!UUID_PATTERN.test(userId) || days === undefined || reason.length < 3) backTo(path, false, 'invalid');

  const { error } = await supabase.rpc('sanction_user', { p_user_id: userId, p_kind: kind, p_days: days, p_reason: reason });
  if (error) {
    console.error('[build4good] sanction_user failed:', error.code, error.message);
    backTo(path, false, error.code === '42501' ? 'forbidden' : 'failed');
  }
  revalidateAll();
  backTo(path, true);
}

/** fields: sanction_id, back */
export async function revokeSanction(formData: FormData): Promise<void> {
  const { supabase } = await requireStaff('/admin/sanctions');
  const id = String(formData.get('sanction_id') ?? '');
  const path = safeAdminPath(formData.get('back')) ?? '/admin/sanctions';
  if (!UUID_PATTERN.test(id)) backTo(path, false, 'invalid');
  const { error } = await supabase.rpc('revoke_sanction', { p_sanction_id: id });
  if (error) console.error('[build4good] revoke_sanction failed:', error.code, error.message);
  revalidateAll();
  backTo(path, !error, 'failed');
}

function safeAdminPath(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? '');
  return /^\/admin\/[a-z-]+$/.test(s) ? s : null;
}

// ---------------------------------------------------------------------------
// Admin only: standing, attestations, skills
// ---------------------------------------------------------------------------

/** fields: user_id, is_moderator ('true'|'false'|''), trust_level ('0'..'3'|'') */
export async function setUserStanding(formData: FormData): Promise<void> {
  const { supabase } = await requireAdmin('/admin/trust');
  const userId = String(formData.get('user_id') ?? '');
  const mod = String(formData.get('is_moderator') ?? '');
  const trust = String(formData.get('trust_level') ?? '');
  if (!UUID_PATTERN.test(userId)) backTo('/admin/trust', false, 'invalid');
  const level = trust === '' ? null : Number(trust);
  if (level !== null && !(Number.isInteger(level) && level >= 0 && level <= 3)) backTo('/admin/trust', false, 'invalid');
  const { error } = await supabase.rpc('admin_set_user_standing', {
    p_user_id: userId,
    p_is_moderator: mod === '' ? null : mod === 'true',
    p_trust_level: level,
  });
  if (error) console.error('[build4good] admin_set_user_standing failed:', error.code, error.message);
  revalidateAll();
  backTo('/admin/trust', !error, 'failed');
}

/** fields: attestation_id, verify ('true'|'false'), note */
export async function verifyAttestation(formData: FormData): Promise<void> {
  const { supabase } = await requireAdmin('/admin/verification');
  const id = String(formData.get('attestation_id') ?? '');
  if (!UUID_PATTERN.test(id)) backTo('/admin/verification', false, 'invalid');
  const { error } = await supabase.rpc('verify_attestation', {
    p_attestation_id: id,
    p_verify: String(formData.get('verify')) === 'true',
    p_note: str(formData, 'note', 1000) || null,
  });
  if (error) console.error('[build4good] verify_attestation failed:', error.code, error.message);
  revalidateAll();
  backTo('/admin/verification', !error, 'failed');
}

/** fields: attestation_id, reason */
export async function revokeAttestation(formData: FormData): Promise<void> {
  const { supabase } = await requireAdmin('/admin/verification');
  const id = String(formData.get('attestation_id') ?? '');
  const reason = str(formData, 'reason', 1000);
  if (!UUID_PATTERN.test(id) || reason.length < 3) backTo('/admin/verification', false, 'invalid');
  const { error } = await supabase.rpc('revoke_attestation', { p_attestation_id: id, p_reason: reason });
  if (error) console.error('[build4good] revoke_attestation failed:', error.code, error.message);
  revalidateAll();
  backTo('/admin/verification', !error, 'failed');
}

/** Approve a skill suggestion: creates a curated skill in the requested discipline. fields: request_id, label (optional edit) */
export async function approveSkillRequest(formData: FormData): Promise<void> {
  const { supabase } = await requireAdmin('/admin/skills');
  const id = String(formData.get('request_id') ?? '');
  if (!UUID_PATTERN.test(id)) backTo('/admin/skills', false, 'invalid');
  const { data: req } = await supabase.from('skill_requests').select('id, label, discipline_id').eq('id', id).maybeSingle();
  const disciplineId = Number(formData.get('discipline_id')) || req?.discipline_id;
  if (!req || !disciplineId) backTo('/admin/skills', false, 'invalid');
  const label = str(formData, 'label', 60) || req!.label;
  const slug = slugify(label).slice(0, 50);
  if (slug.length < 2) backTo('/admin/skills', false, 'invalid');
  const { error } = await supabase
    .from('skills')
    .upsert({ discipline_id: disciplineId, slug, label, is_curated: true }, { onConflict: 'slug', ignoreDuplicates: true });
  if (error) {
    console.error('[build4good] approve skill failed:', error.code, error.message);
    backTo('/admin/skills', false, 'failed');
  }
  await supabase.from('skill_requests').update({ status: 'approved' }).eq('id', id);
  revalidateAll();
  backTo('/admin/skills', true);
}

/** fields: request_id */
export async function rejectSkillRequest(formData: FormData): Promise<void> {
  const { supabase } = await requireAdmin('/admin/skills');
  const id = String(formData.get('request_id') ?? '');
  if (!UUID_PATTERN.test(id)) backTo('/admin/skills', false, 'invalid');
  const { error } = await supabase.from('skill_requests').update({ status: 'rejected' }).eq('id', id);
  revalidateAll();
  backTo('/admin/skills', !error, 'failed');
}
