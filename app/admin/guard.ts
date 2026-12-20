import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { roleOf, type Role } from '@/lib/people/moderation';

async function load(next: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const { data: profile } = await supabase
    .from('users')
    .select('is_admin, is_moderator')
    .eq('id', user.id)
    .single();
  return { supabase, user, role: roleOf(profile) as Role };
}

/** Admin-only pages (tags, verification, skills, role changes). Moderators get a 404. */
export async function requireAdminPage(next = '/admin/tags') {
  const ctx = await load(next);
  if (ctx.role !== 'admin') notFound();
  return ctx;
}

/** Moderation pages: moderators and admins (is_moderator() in the database includes admins). */
export async function requireStaffPage(next = '/admin/flags') {
  const ctx = await load(next);
  if (!ctx.role) notFound();
  return ctx as typeof ctx & { role: 'admin' | 'moderator' };
}
