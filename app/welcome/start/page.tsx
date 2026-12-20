import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';

// Landing point after sign-in: first-timers get the (skippable) 3 questions, everyone else goes on.
// Kept in app/welcome so the auth callback does not need to know about onboarding.
export default async function WelcomeStart({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next: rawNext } = await searchParams;
  const next = safeNext(rawNext);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);

  const { data: profile } = await supabase.from('users').select('onboarding_completed_at').eq('id', user.id).maybeSingle();
  if (profile && !profile.onboarding_completed_at) redirect(`/welcome?next=${encodeURIComponent(next)}`);
  redirect(next);
}
