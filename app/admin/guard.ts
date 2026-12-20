import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function requireAdminPage(next = '/admin/tags') {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);

  const { data: profile } = await supabase
    .from('users')
    .select('is_admin')
    .eq('id', user.id)
    .single();
  if (!profile?.is_admin) notFound();

  return { supabase, user };
}
