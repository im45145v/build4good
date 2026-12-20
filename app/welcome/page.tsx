import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import OnboardingWizard from '@/components/people/onboarding-wizard';
import { safeNext } from '@/lib/safe-next';
import { ERROR_MESSAGES } from '@/lib/people/flash';

export const metadata: Metadata = {
  title: 'Welcome — build4good',
  robots: { index: false },
};

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ error?: string; redo?: string; next?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/welcome');

  const [profileRes, discRes, skillRes] = await Promise.all([
    supabase.from('users').select('handle, onboarding_completed_at').eq('id', user.id).maybeSingle(),
    supabase.from('disciplines').select('slug, label, description, is_professional').order('sort_order'),
    supabase.from('skills').select('id, label, discipline:disciplines(slug)').order('label'),
  ]);

  // Already done once: send people to settings instead of repeating the questions.
  const next = safeNext(sp.next);
  if (profileRes.data?.onboarding_completed_at && !sp.redo) redirect(next === '/' ? '/settings' : next);

  const disciplines = ((discRes.data ?? []) as { slug: string; label: string; description: string | null; is_professional: boolean }[]).map(
    (d) => ({ slug: d.slug, label: d.label, description: d.description, professional: d.is_professional })
  );
  const skills = ((skillRes.data ?? []) as unknown as { id: number; label: string; discipline: { slug: string } | null }[])
    .filter((s) => s.discipline)
    .map((s) => ({ id: s.id, label: s.label, discipline_slug: s.discipline!.slug }));

  return (
    <main className="px-6 pt-10 pb-24">
      <div className="mx-auto mb-8 max-w-2xl">
        <p className="text-sm font-medium text-primary">Welcome to build4good</p>
        <p className="mt-1 text-sm text-muted-foreground">Three quick questions. No profile homework.</p>
      </div>
      <OnboardingWizard
        disciplines={disciplines}
        skills={skills}
        defaultHandle={profileRes.data?.handle ?? ''}
        nextPath={next}
        error={sp.error ? (ERROR_MESSAGES[sp.error] ?? ERROR_MESSAGES.generic) : null}
      />
    </main>
  );
}
