'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';
import { ALWAYS_ON, NOTIFICATION_KINDS } from '@/lib/people/notifications';

async function requireUser(next: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase, userId: user.id };
}

/** Unread count for the bell. Called on window focus (throttled client-side); never polled. */
export async function getUnreadCount(): Promise<number> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return 0;
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .is('read_at', null);
  return count ?? 0;
}

/** fields: id (one notification) */
export async function markNotificationRead(formData: FormData): Promise<void> {
  const { supabase } = await requireUser('/me/notifications');
  const id = Number(formData.get('id'));
  if (!Number.isInteger(id) || id < 1) return;
  await supabase.rpc('mark_notifications_read', { p_ids: [id] });
  revalidatePath('/me/notifications');
  revalidatePath('/', 'layout');
}

export async function markAllNotificationsRead(): Promise<void> {
  const { supabase } = await requireUser('/me/notifications');
  await supabase.rpc('mark_notifications_read', { p_ids: null });
  revalidatePath('/me/notifications');
  revalidatePath('/', 'layout');
}

/** fields: inapp_<kind> and digest_<kind> ('on'), email_digest ('weekly' | 'off') */
export async function saveNotificationPrefs(formData: FormData): Promise<void> {
  const { supabase, userId } = await requireUser('/me/notifications');
  const rows = NOTIFICATION_KINDS.map((type) => ({
    user_id: userId,
    type,
    in_app: ALWAYS_ON.includes(type) ? true : formData.get(`inapp_${type}`) === 'on',
    email: formData.get(`digest_${type}`) === 'on',
  }));
  const { error } = await supabase.from('notification_prefs').upsert(rows, { onConflict: 'user_id,type' });
  if (error) redirect('/me/notifications?error=generic#preferences');
  await supabase
    .from('users')
    .update({ email_digest: formData.get('email_digest') === 'weekly' ? 'weekly' : 'off' })
    .eq('id', userId);
  revalidatePath('/me/notifications');
  redirect('/me/notifications?saved=prefs#preferences');
}

/** Mark one notification read, then go to where it points. fields: id, href */
export async function openNotification(formData: FormData): Promise<void> {
  const { supabase } = await requireUser('/me/notifications');
  const id = Number(formData.get('id'));
  if (Number.isInteger(id) && id > 0) {
    await supabase.rpc('mark_notifications_read', { p_ids: [id] });
    revalidatePath('/', 'layout');
  }
  redirect(safeNext(formData.get('href')));
}
