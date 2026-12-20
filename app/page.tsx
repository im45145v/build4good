import Link from 'next/link';
import type { Metadata } from 'next';
import { HandHelping, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { CURATED_TAGS, type CuratedTag } from '@/lib/tags';
import { PROJECT_STATUSES, STATUS_LABELS } from '@/lib/constants';
import TagFilter from '@/components/tag-filter';
import ProjectCard, { type ProjectCardData } from '@/components/project-card';
import SearchBar from '@/components/directory/search-bar';
import { Chip } from '@/components/directory/chip';
import Pulse, { type PulseStats } from '@/components/directory/pulse';
import EmptyState from '@/components/directory/empty-state';
import { SORTS, directoryHref, type DirectoryState } from '@/components/directory/query';

const PAGE_SIZE = 20;
const HELP_STATUSES = ['idea', 'needs-repo', 'active'];

type SearchParams = Promise<{
  tag?: string;
  page?: string;
  q?: string;
  status?: string;
  sort?: string;
  help?: string;
}>;

function weekAgoIso() {
  return new Date(Date.now() - 7 * 86_400_000).toISOString();
}

function clean(value: string | undefined, max = 80) {
  return (value ?? '').trim().slice(0, max);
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

async function loadPulse(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<PulseStats> {
  const weekAgo = weekAgoIso();
  const [ideas, building, week, members] = await Promise.all([
    supabase.from('projects').select('id', { count: 'exact', head: true }),
    supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .in('status', ['active', 'shipped', 'sponsored']),
    supabase
      .from('upvotes')
      .select('project_id', { count: 'exact', head: true })
      .gte('created_at', weekAgo),
    supabase.from('users').select('id', { count: 'exact', head: true }),
  ]);
  return {
    ideas: ideas.count ?? 0,
    building: building.count ?? 0,
    weekUpvotes: week.count ?? 0,
    members: members.error ? null : members.count,
  };
}

export default async function Home({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const tag = clean(sp.tag) || undefined;
  const q = clean(sp.q);
  const status = (PROJECT_STATUSES as readonly string[]).includes(sp.status ?? '')
    ? sp.status
    : undefined;
  const sort = SORTS.some((s) => s.key === sp.sort) ? sp.sort! : 'featured';
  const help = sp.help ? '1' : undefined;
  const currentPage = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const from = (currentPage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const state: DirectoryState = { q: q || undefined, tag, status, sort, help };

  const supabase = await createClient();

  const [{ data: tagRows }, pulse] = await Promise.all([
    supabase.from('tags').select('slug, label').eq('is_curated', true).order('label'),
    loadPulse(supabase),
  ]);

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
  let hotIds = new Set<string>();

  if (!projectIds || projectIds.length > 0) {
    let query = supabase
      .from('projects')
      .select(
        'id, slug, title, summary, status, upvote_count, featured, help_needed, comments(count), project_tags(tags(slug, label))',
        { count: 'exact' }
      );

    if (projectIds) query = query.in('id', projectIds);
    if (q) {
      // Strip characters that have meaning in PostgREST filter syntax / LIKE.
      const safe = q.replace(/[,()%*\\_.:"']/g, ' ').replace(/\s+/g, ' ').trim();
      if (safe) query = query.or(`title.ilike.%${safe}%,summary.ilike.%${safe}%`);
    }
    if (help) {
      query = query
        .not('help_needed', 'eq', '{}')
        .in('status', status && HELP_STATUSES.includes(status) ? [status] : HELP_STATUSES);
    } else if (status) {
      query = query.eq('status', status);
    }

    if (sort === 'new') query = query.order('created_at', { ascending: false });
    else if (sort === 'top')
      query = query
        .order('upvote_count', { ascending: false })
        .order('created_at', { ascending: false });
    else if (sort === 'active') query = query.order('updated_at', { ascending: false });
    else
      query = query
        .order('featured', { ascending: false })
        .order('updated_at', { ascending: false });

    const { data, count } = await query.range(from, to);
    projects = (data ?? []) as unknown as ProjectCardData[];
    total = count ?? 0;

    const ids = (data ?? []).map((p) => (p as { id: string }).id);
    if (ids.length > 0) {
      const weekAgo = weekAgoIso();
      const { data: recent } = await supabase
        .from('upvotes')
        .select('project_id')
        .in('project_id', ids)
        .gte('created_at', weekAgo);
      const tally = new Map<string, number>();
      for (const row of recent ?? [])
        tally.set(row.project_id, (tally.get(row.project_id) ?? 0) + 1);
      hotIds = new Set([...tally].filter(([, n]) => n >= 2).map(([id]) => id));
    }
  }

  const idByIndex = (i: number) =>
    ((projects[i] as unknown as { id?: string }).id ?? '');
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(q || tag || status || help);

  return (
    <main className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[28rem] max-w-3xl rounded-full bg-primary/15 blur-[130px]"
      />

      <section className="mx-auto max-w-6xl px-6 pt-16 pb-8">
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

      <Pulse stats={pulse} />

      <section aria-label="Search and filters" className="mx-auto flex max-w-6xl flex-col gap-4 px-6 pb-6">
        <SearchBar state={state} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Sort" className="inline-flex rounded-lg border border-border/70 p-0.5 text-sm">
            {SORTS.map((s) => (
              <Link
                key={s.key}
                href={directoryHref(state, { sort: s.key })}
                aria-current={sort === s.key ? 'true' : undefined}
                className={
                  'rounded-md px-3 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-ring ' +
                  (sort === s.key
                    ? 'bg-primary/15 text-foreground'
                    : 'text-muted-foreground hover:text-foreground')
                }
              >
                {s.label}
              </Link>
            ))}
          </div>
          <Chip href={directoryHref(state, { help: help ? undefined : '1' })} active={Boolean(help)}>
            <HandHelping aria-hidden="true" className="size-3.5" />
            Needs a hand
          </Chip>
        </div>

        <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
          <Chip href={directoryHref(state, { status: undefined })} active={!status}>
            Any status
          </Chip>
          {PROJECT_STATUSES.map((s) => (
            <Chip key={s} href={directoryHref(state, { status: s })} active={status === s}>
              {STATUS_LABELS[s]}
            </Chip>
          ))}
        </nav>

        <TagFilter tags={tags} active={tag} state={state} />
      </section>

      <section aria-label="Ideas" className="mx-auto max-w-6xl px-6 pb-16">
        <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
          {total} {total === 1 ? 'idea' : 'ideas'}
          {q ? ` matching “${q}”` : ''}
          {filtered ? ' with these filters' : ''}
        </p>

        {projects.length === 0 ? (
          <EmptyState filtered={filtered} />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project, i) => (
              <ProjectCard
                key={project.slug}
                project={project}
                hot={hotIds.has(idByIndex(i))}
              />
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <nav aria-label="Pagination" className="mt-10 flex items-center justify-between text-sm">
            {currentPage > 1 ? (
              <Link
                href={directoryHref(state, { page: currentPage - 1 })}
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
                href={directoryHref(state, { page: currentPage + 1 })}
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
    </main>
  );
}
