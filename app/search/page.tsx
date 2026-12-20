import Link from 'next/link';
import type { Metadata } from 'next';
import { Compass, FileText, Hammer, Lightbulb, MessageSquare, Search, UserRound, type LucideIcon } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { cn } from 'cn';
import { relativeTime } from '@/components/project/time';
import { Avatar } from '@/components/brand/avatar';
import { LensGlyph } from '@/components/brand/lens-motifs';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { DISCIPLINES } from '@/lib/disciplines';
import {
  KIND_LABELS,
  SEARCH_MAX_PAGE,
  SEARCH_PAGE_SIZE,
  groupHits,
  highlightSegments,
  hitHref,
  parseSearchInput,
  searchHref,
  type SearchHit,
  type SearchKind,
} from '@/lib/home/search';

type SP = Promise<{ q?: string; kind?: string; page?: string }>;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const { q } = parseSearchInput(await searchParams);
  return {
    title: q ? `“${q}” — Search — build4good` : 'Search — build4good',
    description: 'Search ideas, threads, replies, needs and people across build4good.',
    // Result pages are never useful in a search engine index.
    robots: { index: false, follow: true },
  };
}

type Kind = keyof typeof KIND_LABELS;
const KIND_ICON: Record<Kind, LucideIcon> = { project: Lightbulb, thread: MessageSquare, post: FileText, need: Hammer, person: UserRound };
const KIND_TONE: Record<Kind, string> = {
  project: 'bg-primary-soft text-primary-soft-foreground',
  thread: 'bg-sunken text-foreground/80',
  post: 'bg-sunken text-foreground/80',
  need: 'bg-marker-soft text-[oklch(0.38_0.07_70)] dark:text-[oklch(0.9_0.1_88)]',
  person: 'bg-success-soft text-success',
};

function Snippet({ text, quote = false, clamp = true }: { text: string | null; quote?: boolean; clamp?: boolean }) {
  const segs = highlightSegments(text);
  if (segs.length === 0) return null;
  return (
    <p
      className={cn(
        'mt-1.5 text-sm leading-relaxed text-ink-2',
        clamp && 'line-clamp-3',
        quote && 'border-l-2 border-marker pl-3 font-display text-[0.95rem] italic text-foreground/80'
      )}
    >
      {segs.map((s, i) =>
        s.mark ? (
          <mark key={i} className="rounded-sm bg-marker/60 px-0.5 font-medium text-foreground not-italic">{s.text}</mark>
        ) : (
          <span key={i}>{s.text}</span>
        )
      )}
    </p>
  );
}

function Crumb({ hit }: { hit: SearchHit }) {
  if (!hit.project_slug || hit.kind === 'project' || hit.kind === 'person') return null;
  return <span className="truncate capitalize">in {hit.project_slug.replace(/-/g, ' ')}</span>;
}

function HitRow({ hit, handle }: { hit: SearchHit; handle?: string | null }) {
  const kind = (hit.kind in KIND_ICON ? hit.kind : 'post') as Kind;
  const Icon = KIND_ICON[kind];
  const label = KIND_LABELS[kind]?.singular ?? hit.kind;
  const link = (
    <Link href={hitHref(hit, handle)} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
      {hit.title || '(untitled)'}
    </Link>
  );
  return (
    <li className="group relative flex gap-3.5 rounded-xl border border-border bg-card p-4 shadow-xs transition-[border-color,box-shadow] hover:border-input hover:shadow-md focus-within:ring-3 focus-within:ring-ring/35 sm:gap-4 sm:p-5">
      {kind === 'person' ? (
        <Avatar seed={hit.id} name={hit.title} size={44} />
      ) : (
        <span aria-hidden className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', KIND_TONE[kind])}>
          <Icon className="size-[1.15rem]" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="t-caption flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-semibold text-ink-2">{label}</span>
          <Crumb hit={hit} />
          {kind !== 'person' && hit.created_at && (
            <>
              <span aria-hidden>·</span>
              <time dateTime={hit.created_at}>{relativeTime(hit.created_at)}</time>
            </>
          )}
        </div>
        <h3 className={cn('mt-0.5 leading-snug group-hover:text-primary', kind === 'project' ? 't-h3' : 't-h4')}>{link}</h3>
        {/* thread hits only echo their title as the snippet; skip the duplicate */}
        {hit.kind !== 'thread' && <Snippet text={hit.snippet} quote={kind === 'post'} />}
        {kind === 'person' && handle && <p className="t-caption mt-1">@{handle}</p>}
      </div>
    </li>
  );
}

export default async function SearchPage({ searchParams }: { searchParams: SP }) {
  const input = parseSearchInput(await searchParams);
  const { q, kind, page } = input;

  let hits: SearchHit[] = [];
  let sample: SearchHit[] = [];
  let sampleTruncated = false;
  let failed = false;
  const handles = new Map<string, string | null>();

  if (q) {
    const db = await createClient();
    const run = (kinds: string[] | null, limit: number, offset: number) =>
      db.rpc('search_all', { p_query: q, p_kinds: kinds, p_limit: limit, p_offset: offset });
    const ALL_LIMIT = 40;
    // The grouped sample doubles as the per-type tab counts (exact when it is not truncated).
    const [main, all] = await Promise.all([
      run(input.kinds, input.limit + 1, input.offset),
      kind === 'all' ? Promise.resolve(null) : run(null, ALL_LIMIT + 1, 0),
    ]);
    if (main.error) failed = true;
    hits = ((main.data ?? []) as SearchHit[]).filter(Boolean);
    if (all && !all.error) {
      sample = ((all.data ?? []) as SearchHit[]).filter(Boolean);
    } else {
      sample = hits;
    }
    sampleTruncated = kind === 'all' ? hits.length > input.limit : sample.length > ALL_LIMIT;
    const personIds = hits.filter((h) => h.kind === 'person').map((h) => h.id);
    if (personIds.length > 0) {
      const { data: users } = await db.from('users').select('id, handle').in('id', personIds);
      for (const u of (users ?? []) as { id: string; handle: string | null }[]) handles.set(u.id, u.handle);
    }
  }

  const hasMore = kind !== 'all' && hits.length > input.limit && page < SEARCH_MAX_PAGE;
  const shown = kind === 'all' ? hits.slice(0, input.limit) : hits.slice(0, SEARCH_PAGE_SIZE);
  const groups = kind === 'all' ? groupHits(shown) : [];
  const counts = new Map<string, number>();
  for (const h of sample.slice(0, 40)) counts.set(h.kind, (counts.get(h.kind) ?? 0) + 1);
  const showCounts = q && !failed && !sampleTruncated;

  const tabs: { key: SearchKind; label: string; count?: number }[] = [
    { key: 'all', label: 'Everything', count: showCounts ? Math.min(sample.length, 40) : undefined },
    ...(Object.keys(KIND_LABELS) as Kind[]).map((k) => ({
      key: k as SearchKind,
      label: KIND_LABELS[k].plural,
      count: showCounts ? counts.get(k) ?? 0 : undefined,
    })),
  ];

  return (
    <main className="page-shell">
      <div className="container-reading !max-w-[56rem]">
        <header className="mb-8 grid gap-3 sm:mb-10">
          <p className="t-eyebrow">
            <span aria-hidden className="size-1.5 rounded-full bg-marker ring-1 ring-marker-foreground/20" />
            Search
          </p>
          <h1 className="t-h1">{q ? <>Results for <span className="marker-underline">“{q}”</span></> : 'What are you looking for?'}</h1>
          {!q && <p className="t-lead">Ideas, threads, replies, needs and people, all in one place. Hidden content never shows up here.</p>}
        </header>

        <form
          action="/search"
          method="GET"
          role="search"
          className="flex items-center gap-2 rounded-2xl border border-input bg-card p-2 shadow-md focus-within:ring-3 focus-within:ring-ring/35"
        >
          {kind !== 'all' && <input type="hidden" name="kind" value={kind} />}
          <label htmlFor="q" className="sr-only">Search</label>
          <Search aria-hidden className="ml-3 size-5 shrink-0 text-ink-3" />
          <input
            id="q"
            type="search"
            name="q"
            defaultValue={q}
            maxLength={200}
            autoFocus={!q}
            placeholder="Try “privacy”, “flood”, or a skill like “GIS”"
            className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-3 sm:text-lg"
          />
          <button type="submit" className={buttonVariants({ size: 'lg' })}>Search</button>
        </form>

        {q && (
          <nav aria-label="Result type" className="-mx-4 mt-5 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none]">
            {tabs.map((t) => (
              <Link
                key={t.key}
                href={searchHref(q, t.key)}
                aria-current={kind === t.key ? 'true' : undefined}
                className={cn(
                  'inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/45',
                  kind === t.key
                    ? 'border-primary/40 bg-primary-soft text-primary-soft-foreground shadow-xs'
                    : 'border-border bg-card text-ink-2 hover:border-input hover:text-foreground'
                )}
              >
                {t.label}
                {t.count != null && <span className="t-num text-xs opacity-75">{t.count}</span>}
              </Link>
            ))}
          </nav>
        )}

        <div className="mt-8" aria-live="polite">
          {!q && (
            <section aria-labelledby="by-lens" className="grid gap-5">
              <div className="grid gap-1">
                <h2 id="by-lens" className="t-h3">Or browse by lens</h2>
                <p className="t-small text-ink-2">Find the people who see an idea from a particular angle.</p>
              </div>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {DISCIPLINES.map((d) => (
                  <li key={d.slug}>
                    <Link
                      href={`/people?lens=${d.slug}`}
                      className="group flex items-center gap-2.5 rounded-xl border border-border bg-card p-2.5 transition-[border-color,transform] hover:-translate-y-0.5 hover:border-input focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <LensGlyph slug={d.slug} size={32} />
                      <span className="text-sm font-semibold group-hover:text-primary">{d.short}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="t-small flex items-center gap-2 text-ink-2">
                <Compass aria-hidden className="size-4" />
                Or <Link href="/?view=all" className="font-semibold text-primary underline-offset-4 hover:underline">browse every idea</Link>.
              </p>
            </section>
          )}

          {q && failed && (
            <Alert kind="danger" title="Search is not available right now">
              Try again in a moment, or <Link href="/?view=all" className="font-semibold underline">browse all ideas</Link>.
            </Alert>
          )}

          {q && !failed && shown.length === 0 && (
            <EmptyState
              art="no-results"
              title={`Nothing found for “${q}”`}
              description="Try fewer or simpler words, check the spelling, or search for the skill instead of the job title. Quotes find an exact phrase; a minus sign excludes a word."
              action={
                <>
                  <Link href="/?view=all" className={buttonVariants({ variant: 'outline' })}>Browse all ideas</Link>
                  <Link href="/projects/new" className={buttonVariants()}>Post an idea</Link>
                </>
              }
            />
          )}

          {q && kind === 'all' &&
            groups.map((g) => {
              const Icon = KIND_ICON[g.kind];
              return (
                <section key={g.kind} aria-labelledby={`g-${g.kind}`} className="mb-10">
                  <div className="mb-3 flex items-center justify-between gap-3 border-b border-dashed border-input pb-2">
                    <h2 id={`g-${g.kind}`} className="t-h3 flex items-center gap-2">
                      <Icon aria-hidden className="size-[1.1rem] text-primary" />
                      {KIND_LABELS[g.kind].plural}
                      <span className="t-num text-sm font-normal text-ink-3">{g.hits.length}</span>
                    </h2>
                    <Link href={searchHref(q, g.kind)} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
                      Only {KIND_LABELS[g.kind].plural.toLowerCase()}
                    </Link>
                  </div>
                  <ul className={cn('grid gap-3', g.kind === 'person' && 'sm:grid-cols-2')}>
                    {g.hits.slice(0, 6).map((h) => <HitRow key={`${h.kind}-${h.id}`} hit={h} handle={handles.get(h.id)} />)}
                  </ul>
                </section>
              );
            })}

          {q && kind !== 'all' && shown.length > 0 && (
            <ul className={cn('grid gap-3', kind === 'person' && 'sm:grid-cols-2')}>
              {shown.map((h) => <HitRow key={`${h.kind}-${h.id}`} hit={h} handle={handles.get(h.id)} />)}
            </ul>
          )}

          {q && kind !== 'all' && (page > 1 || hasMore) && (
            <Pagination
              page={page}
              totalPages={hasMore ? page + 1 : page}
              hrefFor={(n) => searchHref(q, kind, n)}
              className="mt-10"
            />
          )}
        </div>
      </div>
    </main>
  );
}
