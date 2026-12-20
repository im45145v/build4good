import Link from 'next/link';
import type { Metadata } from 'next';
import { HandHelping, Search, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import NeedCard from '@/components/build/need-card';
import { EmptyBlock, btnOutline, btnPrimary, fieldCls } from '@/components/build/ui';
import { NEED_SIZES, SIZE_META, isNeedSize, isNeedStatus, sizeRange } from '@/lib/build/needs';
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

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:py-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Needs board</h1>
        <p className="mt-1 max-w-prose text-muted-foreground">
          Small, specific asks from ideas looking for your angle. Pick one that fits your lens and your time.
        </p>
      </header>

      {!userId && (
        <p className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-muted/60 p-3 text-sm">
          <span>You are browsing read-only. Sign in to offer help and see what fits you.</span>
          <Link href="/login?next=/needs" className={btnPrimary}>
            Sign in
          </Link>
        </p>
      )}

      <form method="get" action="/needs" className="mt-6 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto]" role="search" aria-label="Filter needs">
        <label className="sr-only" htmlFor="n-q">Search needs</label>
        <input id="n-q" name="q" defaultValue={q} placeholder="Search needs" className={fieldCls} />
        <label className="sr-only" htmlFor="n-lens">Lens</label>
        <select id="n-lens" name="lens" defaultValue={lensSlug} className={fieldCls}>
          <option value="">All lenses</option>
          {DISCIPLINES.map((d) => (
            <option key={d.slug} value={d.slug}>{d.short}</option>
          ))}
        </select>
        <label className="sr-only" htmlFor="n-size">Size</label>
        <select id="n-size" name="size" defaultValue={size} className={fieldCls}>
          <option value="">Any size</option>
          {NEED_SIZES.map((s) => (
            <option key={s} value={s}>{s}: {SIZE_META[s].estimate}</option>
          ))}
        </select>
        <label className="sr-only" htmlFor="n-status">Status</label>
        <select id="n-status" name="status" defaultValue={status} className={fieldCls}>
          <option value="open">Open</option>
          <option value="filled">Filled</option>
          <option value="closed">Closed</option>
          <option value="all">Everything</option>
        </select>
        <button type="submit" className={btnOutline}>
          <Search aria-hidden className="size-4" />
          Apply
        </button>
        {userId && (
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm sm:col-span-5">
            <input type="checkbox" name="fits" value="1" defaultChecked={fits} className="size-4 accent-[var(--primary)]" />
            <Sparkles aria-hidden className="size-4 text-primary" />
            Only needs that fit me
          </label>
        )}
      </form>

      <p className="sr-only" role="status" aria-live="polite">
        {needs.length} {needs.length === 1 ? 'need' : 'needs'} shown
      </p>

      <div className="mt-6">
        {needs.length === 0 ? (
          <EmptyBlock icon={<HandHelping className="size-5" />} title={filtered ? 'No needs match those filters.' : 'No open needs right now.'}>
            {fits ? (
              <>Add skills to your profile so we can match you, or clear the filter.</>
            ) : filtered ? (
              <Link href="/needs" className="text-primary hover:underline">Clear filters</Link>
            ) : (
              <>Check back soon, or <Link href="/" className="text-primary hover:underline">browse ideas</Link> and start a thread.</>
            )}
          </EmptyBlock>
        ) : (
          <ul className="space-y-3">
            {needs.map(({ need, project }) => (
              <li key={need.id}>
                <NeedCard
                  need={need}
                  projectSlug={project?.slug ?? ''}
                  project={project ? { title: project.title, href: `/projects/${project.slug}?tab=needs` } : undefined}
                >
                  {project && (
                    <Link href={`/projects/${project.slug}?tab=needs`} className={need.status === 'open' ? btnPrimary : btnOutline}>
                      {need.status === 'open' ? (userId ? 'View and help' : 'View') : 'View idea'}
                    </Link>
                  )}
                </NeedCard>
              </li>
            ))}
          </ul>
        )}
      </div>

      {hasMore && last && (
        <nav className="mt-6 flex justify-center" aria-label="Pagination">
          <Link href={hrefFor({ cursor: encodeCursor(last.created_at, last.id) })} className={btnOutline} rel="next">
            Show more needs
          </Link>
        </nav>
      )}
    </div>
  );
}
