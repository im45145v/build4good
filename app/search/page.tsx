import Link from 'next/link';
import type { Metadata } from 'next';
import { FileText, Hammer, Lightbulb, MessageSquare, Search, UserRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { cn } from 'cn';
import { relativeTime } from '@/components/project/time';
import HomeLensChip from '@/components/home/lens-chip';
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

const KIND_ICON = { project: Lightbulb, thread: MessageSquare, post: FileText, need: Hammer, person: UserRound } as const;

function Snippet({ text }: { text: string | null }) {
  const segs = highlightSegments(text);
  if (segs.length === 0) return null;
  return (
    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
      {segs.map((s, i) =>
        s.mark ? (
          <mark key={i} className="rounded bg-primary/20 px-0.5 text-foreground">{s.text}</mark>
        ) : (
          <span key={i}>{s.text}</span>
        )
      )}
    </p>
  );
}

function HitRow({ hit, handle }: { hit: SearchHit; handle?: string | null }) {
  const kind = hit.kind as keyof typeof KIND_ICON;
  const Icon = KIND_ICON[kind] ?? FileText;
  const label = KIND_LABELS[kind]?.singular ?? hit.kind;
  return (
    <li className="rounded-2xl border border-border/70 bg-card/50 p-4 transition-colors hover:border-primary/40 focus-within:border-primary/40">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon aria-hidden="true" className="size-3.5 text-primary" />
        <span>{label}</span>
        {hit.project_slug && hit.kind !== 'project' && <span className="truncate">in {hit.project_slug.replace(/-/g, ' ')}</span>}
        {hit.kind !== 'person' && hit.created_at && <time dateTime={hit.created_at}>{relativeTime(hit.created_at)}</time>}
      </div>
      <h3 className="mt-1 font-medium leading-snug">
        <Link href={hitHref(hit, handle)} className="hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">
          {hit.title || '(untitled)'}
        </Link>
      </h3>
      {/* thread hits only echo their title as the snippet; skip the duplicate */}
      {hit.kind !== 'thread' && <Snippet text={hit.snippet} />}
    </li>
  );
}

export default async function SearchPage({ searchParams }: { searchParams: SP }) {
  const input = parseSearchInput(await searchParams);
  const { q, kind, page } = input;

  let hits: SearchHit[] = [];
  let failed = false;
  const handles = new Map<string, string | null>();

  if (q) {
    const db = await createClient();
    const { data, error } = await db.rpc('search_all', {
      p_query: q,
      p_kinds: input.kinds,
      p_limit: input.limit + 1,
      p_offset: input.offset,
    });
    if (error) failed = true;
    hits = ((data ?? []) as SearchHit[]).filter(Boolean);
    const personIds = hits.filter((h) => h.kind === 'person').map((h) => h.id);
    if (personIds.length > 0) {
      const { data: users } = await db.from('users').select('id, handle').in('id', personIds);
      for (const u of (users ?? []) as { id: string; handle: string | null }[]) handles.set(u.id, u.handle);
    }
  }

  const hasMore = kind !== 'all' && hits.length > input.limit && page < SEARCH_MAX_PAGE;
  const shown = kind === 'all' ? hits.slice(0, input.limit) : hits.slice(0, SEARCH_PAGE_SIZE);
  const groups = kind === 'all' ? groupHits(shown) : [];

  const tabs: { key: SearchKind; label: string }[] = [
    { key: 'all', label: 'Everything' },
    ...(Object.keys(KIND_LABELS) as (keyof typeof KIND_LABELS)[]).map((k) => ({ key: k as SearchKind, label: KIND_LABELS[k].plural })),
  ];

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Search</h1>
      <p className="mt-2 text-muted-foreground">Ideas, threads, replies, needs and people, all in one place. Hidden content never shows up here.</p>

      <form action="/search" method="GET" role="search" className="mt-6 flex gap-2">
        {kind !== 'all' && <input type="hidden" name="kind" value={kind} />}
        <label htmlFor="q" className="sr-only">Search</label>
        <div className="relative flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            id="q"
            type="search"
            name="q"
            defaultValue={q}
            maxLength={200}
            autoFocus={!q}
            placeholder="Try “privacy”, “flood”, or a skill like “GIS”"
            className="h-11 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
          />
        </div>
        <button type="submit" className="h-11 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80">Search</button>
      </form>

      {q && (
        <nav aria-label="Result type" className="mt-4 flex flex-wrap gap-2">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={searchHref(q, t.key)}
              aria-current={kind === t.key ? 'true' : undefined}
              className={cn(
                'rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                kind === t.key ? 'border-primary/50 bg-primary/15 text-foreground' : 'border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground'
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      )}

      <div className="mt-6" aria-live="polite">
        {!q && (
          <div className="rounded-2xl border border-dashed border-border/70 p-6">
            <p className="font-medium">Start with a word or two.</p>
            <p className="mt-1 text-sm text-muted-foreground">You can search for a topic, a skill, a place or a person. Browse by lens instead:</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {DISCIPLINES.map((d) => (
                <li key={d.slug}>
                  <Link href={`/people?lens=${d.slug}`} className="rounded-full focus-visible:outline-2 focus-visible:outline-ring"><HomeLensChip slug={d.slug} /></Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {q && failed && (
          <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
            Search is not available right now. Try again in a moment, or <Link href="/?view=all" className="underline">browse all ideas</Link>.
          </p>
        )}

        {q && !failed && shown.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border/70 p-6">
            <p className="font-medium">Nothing found for “{q}”.</p>
            <ul className="mt-2 list-disc pl-5 text-sm text-muted-foreground">
              <li>Try fewer or simpler words. Use quotes for an exact phrase and a minus sign to exclude a word.</li>
              <li>Check the spelling, or search for the skill instead of the job title.</li>
              <li><Link href="/projects/new" className="text-primary underline-offset-4 hover:underline">Post an idea</Link> if nobody has raised it yet.</li>
            </ul>
          </div>
        )}

        {q && kind === 'all' &&
          groups.map((g) => (
            <section key={g.kind} aria-labelledby={`g-${g.kind}`} className="mb-8">
              <div className="mb-2 flex items-center justify-between">
                <h2 id={`g-${g.kind}`} className="font-heading text-lg font-semibold">{KIND_LABELS[g.kind].plural}</h2>
                <Link href={searchHref(q, g.kind)} className="text-sm text-muted-foreground hover:text-foreground">Only {KIND_LABELS[g.kind].plural.toLowerCase()}</Link>
              </div>
              <ul className="grid gap-3">
                {g.hits.slice(0, 6).map((h) => <HitRow key={`${h.kind}-${h.id}`} hit={h} handle={handles.get(h.id)} />)}
              </ul>
            </section>
          ))}

        {q && kind !== 'all' && shown.length > 0 && (
          <ul className="grid gap-3">
            {shown.map((h) => <HitRow key={`${h.kind}-${h.id}`} hit={h} handle={handles.get(h.id)} />)}
          </ul>
        )}

        {q && kind !== 'all' && (page > 1 || hasMore) && (
          <nav aria-label="Pagination" className="mt-8 flex items-center justify-between text-sm">
            {page > 1 ? (
              <Link href={searchHref(q, kind, page - 1)} className="rounded-lg border border-border/70 px-3 py-1.5 text-muted-foreground hover:text-foreground">← Previous</Link>
            ) : <span />}
            <span className="text-muted-foreground">Page {page}</span>
            {hasMore ? (
              <Link href={searchHref(q, kind, page + 1)} className="rounded-lg border border-border/70 px-3 py-1.5 text-muted-foreground hover:text-foreground">Next →</Link>
            ) : <span />}
          </nav>
        )}
      </div>
    </main>
  );
}
