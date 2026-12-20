import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui/page-header';
import { Container, PageShell } from '@/components/ui/layout';
import { createClient } from '@/lib/supabase/server';
import { getActiveRestriction } from '@/lib/forum/standing';
import NewThreadForm from '@/components/forum/new-thread-form';
import {
  ALL_LENS_SLUGS,
  FALLBACK_DISCLAIMER,
  getAdviceDisclaimer,
  getPrimaryLensSlug,
} from '@/lib/forum/data';
import { pickDefaultLens } from '@/lib/forum/lens';

export const metadata: Metadata = {
  title: 'Start a thread — build4good',
  robots: { index: false },
};

type SearchParams = Promise<{ type?: string; wanted?: string | string[]; lens?: string }>;

export default async function NewThreadPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: project } = await supabase
    .from('projects')
    .select('id, slug, title')
    .eq('slug', slug)
    .maybeSingle();
  if (!project) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const qs = new URLSearchParams(
      Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => [k, x]))
    ).toString();
    redirect(
      `/login?next=${encodeURIComponent(`/projects/${slug}/t/new${qs ? `?${qs}` : ''}`)}`
    );
  }

  const [primary, disclaimer, teamRes, restriction] = await Promise.all([
    getPrimaryLensSlug(supabase, user.id),
    getAdviceDisclaimer(supabase),
    supabase.rpc('is_team_member', { p_project_id: project.id }),
    getActiveRestriction(supabase, user.id),
  ]);

  const wantedRaw = Array.isArray(sp.wanted) ? sp.wanted : sp.wanted ? [sp.wanted] : [];
  const wanted = wantedRaw.filter((w) => ALL_LENS_SLUGS.includes(w)).slice(0, 3);
  const defaultLens = pickDefaultLens(sp.lens ?? primary, ALL_LENS_SLUGS);

  return (
    <PageShell>
      <Container size="reading">
      <PageHeader
        breadcrumbs={[
          { label: 'Ideas', href: '/' },
          { label: project.title, href: `/projects/${slug}` },
          { label: 'Start a thread' },
        ]}
        eyebrow="New thread"
        title="Put a question to the table"
        description="Pick a type, say what you see from your lens, and give people something specific to answer."
      />

      <div>
        <NewThreadForm
          projectId={project.id}
          slug={project.slug}
          defaultType={sp.type ?? (wanted.length ? 'expert_wanted' : 'question')}
          defaultWanted={wanted}
          defaultLens={defaultLens}
          disclaimer={disclaimer?.body ?? FALLBACK_DISCLAIMER}
          isTeam={teamRes.data === true}
          restriction={restriction}
        />
      </div>
      </Container>
    </PageShell>
  );
}
