import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CURATED_TAGS, type CuratedTag } from '@/lib/tags';
import ProjectForm from '@/components/project-form';

export const metadata: Metadata = {
  title: 'Post an idea — build4good',
  description:
    'Share a social-impact software idea and find volunteers to help build it.',
  openGraph: {
    title: 'Post an idea — build4good',
    description:
      'Share a social-impact software idea and find volunteers to help build it.',
    type: 'website',
  },
};

export default async function NewProjectPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/projects/new');

  const { data: tagRows } = await supabase
    .from('tags')
    .select('slug, label')
    .eq('is_curated', true)
    .order('label');

  const tags: CuratedTag[] =
    tagRows && tagRows.length > 0 ? tagRows : CURATED_TAGS;

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <header className="mb-8 max-w-2xl">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          Post an idea
        </h1>
        <p className="mt-2 text-muted-foreground">
          Keep it concrete and human. A good idea says what changes for people
          if it exists — and what kind of help would move it forward.
        </p>
      </header>
      <ProjectForm tags={tags} />
    </main>
  );
}