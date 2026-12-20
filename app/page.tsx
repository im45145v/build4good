import Link from 'next/link';
import type { Metadata } from 'next';
import { Plus } from 'lucide-react';
import { cn } from 'cn';
import { createClient } from '@/lib/supabase/server';
import { CURATED_TAGS, type CuratedTag } from '@/lib/tags';
import TagFilter from '@/components/tag-filter';
import ProjectCard, {
  type ProjectCardData,
} from '@/components/project-card';

const PAGE_SIZE = 20;

type SearchParams = Promise<{ tag?: string; page?: string }>;

function pageHref(tag: string | undefined, page: number) {
  const params = new URLSearchParams();
  if (tag) params.set('tag', tag);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/?${query}` : '/';
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { tag } = await searchParams;
  const label = tag
    ? CURATED_TAGS.find((item) => item.slug === tag)?.label ?? tag
    : null;

  const title = label ? `${label} ideas — build4good` : 'Ideas — build4good';
  const description = label
    ? `Social-impact software ideas tagged ${label}, open for volunteer contributors.`
    : 'Browse social-impact software ideas and upvote the ones you want to help build.';

  return {
    title,
    description,
    openGraph: { title, description, type: 'website' },
  };
}

export default async function Home({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { tag, page } = await searchParams;
  const currentPage = Math.max(1, Number.parseInt(page ?? '1', 10) || 1);
  const from = (currentPage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const supabase = await createClient();

  const { data: tagRows } = await supabase
    .from('tags')
    .select('slug, label')
    .eq('is_curated', true)
    .order('label');

  const tags: CuratedTag[] =
    tagRows && tagRows.length > 0 ? tagRows : CURATED_TAGS;

  let projectIds: string[] | null = null;
  if (tag) {
    const { data: tagRow } = await supabase
      .from('tags')
      .select('id')
      .eq('slug', tag)
      .maybeSingle();

    if (!tagRow) {
      projectIds = [];
    } else {
      const { data: links } = await supabase
        .from('project_tags')
        .select('project_id')
        .eq('tag_id', tagRow.id);
      projectIds = (links ?? []).map((link) => link.project_id);
    }
  }

  let projects: ProjectCardData[] = [];
  let total = 0;

  if (!projectIds || projectIds.length > 0) {
    let query = supabase
      .from('projects')
      .select(
        'slug, title, summary, status, upvote_count, featured, project_tags(tags(slug, label))',
        { count: 'exact' }
      )
      .order('featured', { ascending: false })
      .order('updated_at', { ascending: false })
      .range(from, to);

    if (projectIds) query = query.in('id', projectIds);

    const { data, count } = await query;
    projects = (data ?? []) as unknown as ProjectCardData[];
    total = count ?? 0;
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[28rem] max-w-3xl rounded-full bg-primary/15 blur-[130px]"
      />

      <section className="mx-auto max-w-6xl px-6 pt-16 pb-10">
        <p className="text-xs font-medium uppercase tracking-wide text-primary">
          The directory
        </p>
        <div className="mt-3 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h1 className="font-heading text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Where good ideas grow into software anyone can continue.
            </h1>
            <p className="mt-3 text-muted-foreground">
              Browse social-impact ideas, upvote the ones that matter, and help
              move them from an idea to something people can use.
            </p>
          </div>
          <Link
            href="/projects/new"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80"
          >
            <Plus className="size-4" />
            Post an idea
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-6">
        <TagFilter tags={tags} active={tag} />
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16">
        <p className="mb-4 text-sm text-muted-foreground">
          {total} {total === 1 ? 'idea' : 'ideas'}
          {tag ? ' in this tag' : ''}
        </p>

        {projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/70 p-10 text-center">
            <p className="text-muted-foreground">
              {tag
                ? 'No ideas carry this tag yet.'
                : 'No ideas yet — be the first to post one.'}
            </p>
            <Link
              href="/projects/new"
              className="mt-4 inline-flex items-center gap-2 text-sm text-primary hover:underline"
            >
              <Plus className="size-4" />
              Post an idea
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <nav className="mt-10 flex items-center justify-between text-sm">
            {currentPage > 1 ? (
              <Link
                href={pageHref(tag, currentPage - 1)}
                className="rounded-lg border border-border/70 px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground"
              >
                ← Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="text-muted-foreground">
              Page {currentPage} of {totalPages}
            </span>
            {currentPage < totalPages ? (
              <Link
                href={pageHref(tag, currentPage + 1)}
                className="rounded-lg border border-border/70 px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground"
              >
                Next →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>

      <footer className="border-t border-border/70">
        <div
          className={cn(
            'mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-6 text-sm text-muted-foreground sm:flex-row'
          )}
        >
          <p>build4good — a non-commercial public-good project.</p>
          <p className="text-xs">Released under the MIT license.</p>
        </div>
      </footer>
    </main>
  );
}