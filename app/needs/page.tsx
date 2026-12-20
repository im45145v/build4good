import Link from 'next/link';
import type { Metadata } from 'next';
import { Search, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import NeedCard from '@/components/build/need-card';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Container, PageShell } from '@/components/ui/layout';
import { PageHeader } from '@/components/ui/page-header';
import { Segmented } from '@/components/ui/segmented';
import { NEED_SIZES, isNeedSize, isNeedStatus, sizeRange } from '@/lib/build/needs';
import { decodeCursor, encodeCursor } from '@/lib/build/cursor';
import { DISCIPLINES } from '@/lib/disciplines';
import { NEED_COLS, loadDisciplineMaps, loadViewer, toNeed } from '@/lib/build/data';
import type { NeedView } from '@/lib/build/types';

export const metadata: Metadata = {
  title: 'Needs board — build4good',
  description: 'Small, specific ways to help ideas that need your skills. Pick a need that fits your lens and your time.',
  openGraph: { title: 'Needs board — build4good', type: 'website' },
};

const PAGE_SIZE = 12;

type Params = Promise<{ lens?: string; size?: string; status?: string; fits?: string; q?: string; cursor?: string }>;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export default async function NeedsPage({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 80);
  const lensSlug = DISCIPLINES.some((d) => d.slug === sp.lens) ? sp.lens! : '';
  const size = isNeedSize(sp.size) ? sp.size : '';
  const status = sp.status === 'all' || isNeedStatus(sp.status) ? sp.status : 'open';
  const cursor = decodeCursor(sp.cursor);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const userId = user?.id ?? null;
  const fits = sp.fits === '1' && !!userId;

  const [maps, viewer] = await Promise.all([loadDisciplineMaps(supabase), loadViewer(supabase, userId)]);

  let fitIds: string[] | null = null;
  let fitOrder = new Map<string, number>();
  if (fits) {
    const { data } = await supabase.rpc('match_needs_for_user', { p_limit: 50 });
    const rows = (data ?? []) as { need_id: string; score: number }[];
    fitIds = rows.map((r) => r.need_id);
    fitOrder = new Map(rows.map((r, i) => [r.need_id, i]));
  }

  let rows: Row[] = [];
  let hasMore = false;
  if (!fitIds || fitIds.length > 0) {
    let query = supabase
      .from('project_needs')
      .select(`${NEED_COLS}, project:projects!inner(slug, title, status)`)
      .neq('project.status', 'archived')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });
    if (status !== 'all') query = query.eq('status', status);
    if (lensSlug && maps.bySlug.has(lensSlug)) query = query.eq('discipline_id', maps.bySlug.get(lensSlug)!);
    if (size) {
      const r = sizeRange(size);
      query = query.gte('est_hours_total', r.min);
      if (r.max !== null) query = query.lte('est_hours_total', r.max);
    }
    if (q) query = query.ilike('title', `%${q.replace(/[\\%_,()]/g, ' ')}%`);
    if (fitIds) query = query.in('id', fitIds);
    else {
      if (cursor) {
        query = query.or(`created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`);
      }
      query = query.limit(PAGE_SIZE + 1);
    }
    const { data } = await query;
    rows = (data ?? []) as Row[];
    if (!fitIds && rows.length > PAGE_SIZE) {
      hasMore = true;
      rows = rows.slice(0, PAGE_SIZE);
    }
  }

  let needs = rows.map((r) => ({
    need: toNeed(r, maps, viewer) as NeedView,
    project: Array.isArray(r.project) ? r.project[0] : r.project,
  }));
  if (status === 'open') needs = needs.filter((n) => n.need.status === 'open');
  if (fitIds) needs.sort((a, b) => (fitOrder.get(a.need.id) ?? 0) - (fitOrder.get(b.need.id) ?? 0));
  const last = rows[rows.length - 1];

  const hrefFor = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (lensSlug) p.set('lens', lensSlug);
    if (size) p.set('size', size);
    if (status !== 'open') p.set('status', status);
    if (fits) p.set('fits', '1');
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    const s = p.toString();
    return s ? `/needs?${s}` : '/needs';
  };
  const filtered = !!(q || lensSlug || size || fits || status !== 'open');

  const featuredId = userId ? needs.find((n) => n.need.status === 'open' && (n.need.fitsLens || n.need.fitsTime))?.need.id ?? null : null;
  const ordered = featuredId ? [needs.find((n) => n.need.id === featuredId)!, ...needs.filter((n) => n.need.id !== featuredId)] : needs;

  return (
    <PageShell>
      <Container size="wide">
        <PageHeader
          eyebrow="Needs board"
          title="Small asks, real impact"
          description="Specific, bounded asks from ideas looking for your angle. Pick one that fits your lens and your time: an hour is plenty."
          actions={
            <Link href="/projects/new" className={buttonVariants({ variant: 'outline' })}>
              Post an idea
            </Link>
          }
          className="mb-6 sm:mb-6"
        />

        {!userId && (
          <Alert
            kind="info"
            title="You are browsing read-only"
            className="mb-5"
            action={
              <Link href="/login?next=/needs" className={buttonVariants({ size: 'sm' })}>
                Sign in
              </Link>
            }
          >
            Sign in to offer help and see which needs fit you.
          </Alert>
        )}

        <form
          method="get"
          action="/needs"
          role="search"
          aria-label="Filter needs"
          className="z-20 lg:sticky lg:top-16 -mx-2 mb-6 grid gap-3 rounded-xl border border-border bg-background/90 p-3 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/75 sm:mx-0 lg:grid-cols-[minmax(0,1fr)_11rem_auto_auto]"
        >
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <label className="sr-only" htmlFor="n-q">Search needs</label>
            <Input id="n-q" name="q" defaultValue={q} placeholder="Search needs" className="pl-9" />
          </div>
          <div>
            <label className="sr-only" htmlFor="n-lens">Lens</label>
            <Select id="n-lens" name="lens" defaultValue={lensSlug}>
              <option value="">All lenses</option>
              {DISCIPLINES.map((d) => (
                <option key={d.slug} value={d.slug}>{d.short}</option>
              ))}
            </Select>
          </div>
          <div className="flex gap-2 overflow-x-auto">
            <Segmented
              label="Size"
              name="size"
              size="sm"
              defaultValue={size}
              options={[{ value: '', label: 'Any size' }, ...NEED_SIZES.map((s) => ({ value: s, label: s }))]}
              className="self-center"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="max-w-full overflow-x-auto">
              <Segmented
                label="Status"
                name="status"
                size="sm"
                defaultValue={status}
                options={[
                  { value: 'open', label: 'Open' },
                  { value: 'filled', label: 'Filled' },
                  { value: 'closed', label: 'Closed' },
                  { value: 'all', label: 'All' },
                ]}
              />
            </div>
            <Button type="submit" variant="primary" leadingIcon={<Search />}>
              Apply
            </Button>
          </div>
          {userId && (
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium lg:col-span-4">
              <Checkbox name="fits" value="1" defaultChecked={fits} />
              <Sparkles aria-hidden className="size-4 text-primary" />
              Only needs that fit me
            </label>
          )}
        </form>

        <p className="sr-only" role="status" aria-live="polite">
          {needs.length} {needs.length === 1 ? 'need' : 'needs'} shown
        </p>

        {needs.length === 0 ? (
          <EmptyState
            art={filtered ? 'no-results' : 'needs'}
            title={filtered ? 'No needs match those filters' : 'No open needs right now'}
            description={
              fits ? 'Add skills to your profile so we can match you, or clear the filter.' : filtered ? 'Try fewer filters, or a different lens.' : 'Check back soon, or browse ideas and start a thread.'
            }
            action={
              filtered ? (
                <Link href="/needs" className={buttonVariants({ variant: 'outline' })}>Clear filters</Link>
              ) : (
                <Link href="/" className={buttonVariants({ variant: 'outline' })}>Browse ideas</Link>
              )
            }
          />
        ) : (
          <ul className="stagger grid gap-4 lg:grid-cols-2">
            {ordered.map(({ need, project }) => (
              <li key={need.id} className={need.id === featuredId ? 'lg:col-span-2' : undefined}>
                <NeedCard
                  need={need}
                  featured={need.id === featuredId}
                  projectSlug={project?.slug ?? ''}
                  project={project ? { title: project.title, href: `/projects/${project.slug}?tab=needs` } : undefined}
                >
                  {project && (
                    <Link href={`/projects/${project.slug}?tab=needs`} className={buttonVariants({ variant: need.status === 'open' ? 'primary' : 'outline' })}>
                      {need.status === 'open' ? (userId ? 'View and help' : 'View') : 'View idea'}
                    </Link>
                  )}
                </NeedCard>
              </li>
            ))}
          </ul>
        )}

        {hasMore && last && (
          <nav className="mt-8 flex justify-center" aria-label="Pagination">
            <Link href={hrefFor({ cursor: encodeCursor(last.created_at, last.id) })} className={buttonVariants({ variant: 'outline' })} rel="next">
              Show more needs
            </Link>
          </nav>
        )}
      </Container>
    </PageShell>
  );
}
