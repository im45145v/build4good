import Link from 'next/link';
import { redirect } from 'next/navigation';
import { HandHelping, LayoutGrid, List, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { CURATED_TAGS, type CuratedTag } from '@/lib/tags';
import { PROJECT_STATUSES, STATUS_LABELS } from '@/lib/constants';
import TagFilter from '@/components/tag-filter';
import ProjectCard, { type ProjectCardData } from '@/components/project-card';
import SearchBar from '@/components/directory/search-bar';
import { Chip } from '@/components/directory/chip';
import Pulse, { type PulseStats } from '@/components/directory/pulse';
import EmptyState from '@/components/directory/empty-state';
import LinkSegmented from '@/components/directory/link-segmented';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { buttonVariants } from '@/components/ui/button';
import { StatusPill } from '@/components/ui/chip';
import { loadLensCoverage } from '@/lib/home/data';
import { SORTS, directoryHref, type DirectoryState } from '@/components/directory/query';

const PAGE_SIZE = 20;
const HELP_STATUSES = ['idea', 'needs-repo', 'active'];

export type DirectoryParams = {
  tag?: string;
  page?: string;
  q?: string;
  status?: string;
  sort?: string;
  help?: string;
  view?: string;
  layout?: string;
};

function weekAgoIso() {
  return new Date(Date.now() - 7 * 86_400_000).toISOString();
}

function clean(value: string | undefined, max = 80) {
  return (value ?? '').trim().slice(0, max);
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

export default async function DirectoryView({ sp }: { sp: DirectoryParams }) {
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

  const layout = sp.layout === 'list' ? 'list' : 'grid';
  const state: DirectoryState = { q: q || undefined, tag, status, sort, help, layout };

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
        'id, slug, title, summary, status, upvote_count, featured, help_needed, thread_count, open_needs_count, project_tags(tags(slug, label))',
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

    if (currentPage > 1) {
      // Beyond the last page PostgREST answers 416; learn the total first (only for page > 1) and redirect.
      const probe = await query.range(0, 0);
      const lastPage = Math.max(1, Math.ceil((probe.count ?? 0) / PAGE_SIZE));
      if (currentPage > lastPage) redirect(directoryHref(state, { page: lastPage }));
    }
    const { data, count, error } = await query.range(from, to);
    if (error?.code === 'PGRST103') {
      // Page beyond the last one (PostgREST 416): re-ask for page 1 only to learn
      // the total, then send the visitor to the real last page.
      const first = await query.range(0, PAGE_SIZE - 1);
      const lastPage = Math.max(1, Math.ceil((first.count ?? 0) / PAGE_SIZE));
      redirect(directoryHref(state, { page: lastPage }));
    }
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

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(q || tag || status || help);
  const coverage = await loadLensCoverage(
    supabase,
    projects.map((p) => p.id ?? '')
  );
  const activeTagLabel = tag ? tags.find((t) => t.slug === tag)?.label ?? tag : null;

  return (
    <main className="relative overflow-x-clip pb-20">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 bg-blueprint opacity-40 mask-fade-b" />

      <div className="container-content pt-8 sm:pt-12">
        <PageHeader
          breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'All ideas' }]}
          eyebrow="The directory"
          title={activeTagLabel ? `${activeTagLabel} ideas` : 'Every idea, in one place.'}
          description="Search, filter and sort. Upvote the ones that matter, and find the ones that need your lens."
          actions={
            <Link href="/projects/new" className={buttonVariants({ size: 'lg' })}>
              <Plus aria-hidden className="size-4" />
              Post an idea
            </Link>
          }
          meta={<Pulse stats={pulse} />}
          className="mb-6 sm:mb-6"
        />
      </div>

      <div className="sticky top-16 z-30 border-y border-border bg-background/90 backdrop-blur-xl">
        <section aria-label="Search and sort" className="container-content flex flex-wrap items-center gap-2.5 py-2.5">
          <SearchBar state={state} />
          <LinkSegmented
            label="Sort"
            active={sort}
            items={SORTS.map((s) => ({ key: s.key, label: s.label, href: directoryHref(state, { sort: s.key }) }))}
            className="max-w-full overflow-x-auto"
          />
          <LinkSegmented
            label="Layout"
            iconOnly
            active={layout}
            items={[
              { key: 'grid', label: 'Grid view', href: directoryHref(state, { layout: 'grid' }), icon: <LayoutGrid aria-hidden /> },
              { key: 'list', label: 'List view', href: directoryHref(state, { layout: 'list' }), icon: <List aria-hidden /> },
            ]}
          />
        </section>
      </div>

      <section aria-label="Filters" className="container-content grid gap-3 pb-2 pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Filter by status" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [scrollbar-width:none]">
            <Chip href={directoryHref(state, { status: undefined })} active={!status}>
              Any status
            </Chip>
            {PROJECT_STATUSES.map((s) => (
              <Chip key={s} href={directoryHref(state, { status: s })} active={status === s}>
                {STATUS_LABELS[s]}
              </Chip>
            ))}
          </nav>
          <Chip href={directoryHref(state, { help: help ? undefined : '1' })} active={Boolean(help)} className="sm:ml-auto">
            <HandHelping aria-hidden="true" />
            Needs a hand
          </Chip>
        </div>
        <TagFilter tags={tags} active={tag} state={state} />
      </section>

      <section aria-label="Ideas" className="container-content pt-4">
        <p className="t-small mb-4 flex flex-wrap items-center gap-x-2 text-ink-2" aria-live="polite">
          <span className="font-display text-lg font-semibold text-foreground t-num">{total}</span>
          {total === 1 ? 'idea' : 'ideas'}
          {q ? <>matching <q className="font-medium text-foreground">{q}</q></> : null}
          {filtered ? 'with these filters' : ''}
          {status && <StatusPill status={status} />}
          {filtered && (
            <Link href="/?view=all" className="ml-1 font-semibold text-primary underline-offset-4 hover:underline">
              Clear filters
            </Link>
          )}
        </p>

        {projects.length === 0 ? (
          <EmptyState filtered={filtered} />
        ) : layout === 'list' ? (
          <div className="grid gap-2.5 stagger">
            {projects.map((project) => (
              <ProjectCard
                key={project.slug}
                project={project}
                variant="row"
                hot={hotIds.has(project.id ?? '')}
                lenses={coverage.get(project.id ?? '') ?? []}
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 stagger">
            {projects.map((project) => (
              <ProjectCard
                key={project.slug}
                project={project}
                hot={hotIds.has(project.id ?? '')}
                lenses={coverage.get(project.id ?? '') ?? []}
              />
            ))}
          </div>
        )}

        <Pagination
          page={currentPage}
          totalPages={totalPages}
          hrefFor={(n) => directoryHref(state, { page: n })}
          className="mt-12"
        />
      </section>
    </main>
  );
}
