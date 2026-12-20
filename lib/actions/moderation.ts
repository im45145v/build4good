'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { UUID_PATTERN } from '@/lib/actions/errors';

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/admin/flags');
  const { data: profile } = await supabase
    .from('users')
    .select('is_admin')
    .eq('id', user.id)
    .single();
  if (!profile?.is_admin) redirect('/');
  return supabase;
}

async function revalidateAdminViews(supabase: Awaited<ReturnType<typeof createClient>>, itemType: string, itemId: string) {
  revalidatePath('/admin/flags');
  revalidatePath('/admin/hidden');
  revalidatePath('/');
  let projectId: string | null = null;
  if (itemType === 'project') projectId = itemId;
  else if (itemType === 'comment') {
    const { data } = await supabase
      .from('comments')
      .select('project_id')
      .eq('id', itemId)
      .maybeSingle();
    projectId = data?.project_id ?? null;
  }
  if (projectId) {
    const { data } = await supabase
      .from('projects')
      .select('slug')
      .eq('id', projectId)
      .maybeSingle();
    if (data?.slug) revalidatePath(`/projects/${data.slug}`);
  }
}

/** fields: item_type ('project'|'comment'), item_id, hide ('true'|'false'), reason */
export async function moderateItem(formData: FormData): Promise<void> {
  const supabase = await requireAdmin();
  const itemType = String(formData.get('item_type') ?? '');
  const itemId = String(formData.get('item_id') ?? '');
  const hide = String(formData.get('hide') ?? '') === 'true';
  const reason = String(formData.get('reason') ?? '').trim().slice(0, 500);

  if (
    (itemType !== 'project' && itemType !== 'comment') ||
    !UUID_PATTERN.test(itemId)
  )
    return;

  const { error } = await supabase.rpc('moderate_item', {
    p_item_type: itemType,
    p_item_id: itemId,
    p_hide: hide,
    p_reason: reason || null,
  });
  if (error) console.error('[build4good] moderate_item failed:', error.code, error.message);

  await revalidateAdminViews(supabase, itemType, itemId);
}

/** fields: flag_id, resolution ('dismissed'|'actioned') */
export async function resolveFlag(formData: FormData): Promise<void> {
  const supabase = await requireAdmin();
  const flagId = String(formData.get('flag_id') ?? '');
  const resolution = String(formData.get('resolution') ?? '');

  if (
    !UUID_PATTERN.test(flagId) ||
    (resolution !== 'dismissed' && resolution !== 'actioned')
  )
    return;

  const { data: flag } = await supabase
    .from('flags')
    .select('item_type, item_id')
    .eq('id', flagId)
    .maybeSingle();

  const { error } = await supabase.rpc('resolve_flag', {
    p_flag_id: flagId,
    p_resolution: resolution,
  });
  if (error) console.error('[build4good] resolve_flag failed:', error.code, error.message);

  await revalidateAdminViews(supabase, flag?.item_type ?? '', flag?.item_id ?? '');
}
