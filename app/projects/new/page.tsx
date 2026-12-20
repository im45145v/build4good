import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CURATED_TAGS, type CuratedTag } from '@/lib/tags';
import ProjectForm from '@/components/project-form';
import { PageHeader } from '@/components/ui/page-header';
import { Container, PageShell } from '@/components/ui/layout';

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
    <PageShell>
      <Container size="wide">
        <PageHeader
          eyebrow="Post an idea"
          title="Share an idea worth building"
          description="Keep it concrete and human. A good idea says what changes for people if it exists, and which kinds of help would move it forward."
          breadcrumbs={[{ label: 'Ideas', href: '/' }, { label: 'Post an idea' }]}
        />
        <ProjectForm tags={tags} />
      </Container>
    </PageShell>
  );
}
