import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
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

  const [primary, disclaimer, teamRes] = await Promise.all([
    getPrimaryLensSlug(supabase, user.id),
    getAdviceDisclaimer(supabase),
    supabase.rpc('is_team_member', { p_project_id: project.id }),
  ]);

  const wantedRaw = Array.isArray(sp.wanted) ? sp.wanted : sp.wanted ? [sp.wanted] : [];
  const wanted = wantedRaw.filter((w) => ALL_LENS_SLUGS.includes(w)).slice(0, 3);
  const defaultLens = pickDefaultLens(sp.lens ?? primary, ALL_LENS_SLUGS);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <Link
        href={`/projects/${slug}`}
        className="inline-flex min-h-10 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden />
        Back to {project.title}
      </Link>
      <h1 className="mt-3 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
        Start a thread
      </h1>
      <p className="mt-2 text-muted-foreground">
        Pick a type, say what you see from your lens, and give people something specific to answer.
      </p>

      <div className="mt-8">
        <NewThreadForm
          projectId={project.id}
          slug={project.slug}
          defaultType={sp.type ?? (wanted.length ? 'expert_wanted' : 'question')}
          defaultWanted={wanted}
          defaultLens={defaultLens}
          disclaimer={disclaimer?.body ?? FALLBACK_DISCLAIMER}
          isTeam={teamRes.data === true}
        />
      </div>
    </main>
  );
}
