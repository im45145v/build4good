import Link from 'next/link';
import { Plus, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import ThreadFiltersBar from '@/components/forum/thread-filters';
import ThreadRow, { type ThreadSummary } from '@/components/forum/thread-row';
import { getDisciplineMaps, PERSON_SELECT, ALL_LENS_SLUGS } from '@/lib/forum/data';
import { previewText } from '@/lib/forum/templates';
import {
  applyThreadFilters,
  cursorFor,
  encodeCursor,
  parseThreadFilters,
  threadListHref,
  type ThreadQueryBuilder,
} from '@/lib/forum/thread-query';
import { FORUM_LIMITS, type ThreadRow as ThreadRowType } from '@/lib/forum/types';

type Raw = Record<string, string | string[] | undefined>;

const THREAD_COLUMNS =
  'id, project_id, author_id, type, title, pinned, locked, resolved_at, accepted_post_id, is_legacy, reply_count, last_post_at, created_at, hidden_at';

export default async function DiscussionTab({
  project,
  userId,
  searchParams,
  presentLenses,
}: {
  project: { id: string; slug: string; title: string };
  userId: string | null;
  searchParams: Raw;
  presentLenses: string[];
}) {
  const supabase = await createClient();
  const maps = await getDisciplineMaps();
  const filters = parseThreadFilters(searchParams, ALL_LENS_SLUGS);
  const lensId = filters.lens ? (maps.slugToId.get(filters.lens) ?? null) : null;

  const select = `${THREAD_COLUMNS}, author:users!threads_author_id_fkey(${PERSON_SELECT})${
    lensId !== null ? ', posts!posts_thread_id_fkey!inner(lens_discipline_id)' : ''
  }`;

  const run = (pinned: boolean, limit: number) =>
    applyThreadFilters(
      supabase.from('threads').select(select) as unknown as ThreadQueryBuilder,
      filters,
      { projectId: project.id, pinned, lensId, limit }
    ) as unknown as PromiseLike<{ data: unknown[] | null }>;

  const [pinnedRes, mainRes] = await Promise.all([
    filters.cursor ? Promise.resolve({ data: [] as unknown[] }) : run(true, 3),
    run(false, FORUM_LIMITS.PAGE_SIZE + 1),
  ]);

  const mainRows = (mainRes.data ?? []) as unknown as ThreadRowType[];
  const hasMore = mainRows.length > FORUM_LIMITS.PAGE_SIZE;
  const pageRows = hasMore ? mainRows.slice(0, FORUM_LIMITS.PAGE_SIZE) : mainRows;
  const rows = [...((pinnedRes.data ?? []) as unknown as ThreadRowType[]), ...pageRows];

  // Previews (opening posts) and participating lenses for the visible threads.
  const ids = rows.map((r) => r.id);
  const [opsRes, lensRes] = ids.length
    ? await Promise.all([
        supabase
          .from('posts')
          .select('thread_id, body, lens_discipline_id')
          .in('thread_id', ids)
          .eq('is_op', true),
        supabase
          .from('posts')
          .select('thread_id, lens_discipline_id')
          .in('thread_id', ids)
          .not('lens_discipline_id', 'is', null)
          .is('hidden_at', null)
          .is('deleted_at', null)
          .limit(1000),
      ])
    : [{ data: [] }, { data: [] }];

  const ops = new Map<string, { body: string; lens: string | null }>();
  for (const o of (opsRes.data ?? []) as { thread_id: string; body: string; lens_discipline_id: number | null }[]) {
    ops.set(o.thread_id, {
      body: o.body,
      lens: o.lens_discipline_id != null ? (maps.idToSlug.get(o.lens_discipline_id) ?? null) : null,
    });
  }
  const lensesByThread = new Map<string, string[]>();
  for (const p of (lensRes.data ?? []) as { thread_id: string; lens_discipline_id: number }[]) {
    const slug = maps.idToSlug.get(p.lens_discipline_id);
    if (!slug) continue;
    const list = lensesByThread.get(p.thread_id) ?? [];
    if (!list.includes(slug)) list.push(slug);
    lensesByThread.set(p.thread_id, list);
  }

  const summaries: ThreadSummary[] = rows.map((r) => {
    const op = ops.get(r.id);
    return {
      ...r,
      author: (r as unknown as { author: ThreadRowType['author'] }).author ?? null,
      preview: previewText(op?.body ?? ''),
      opLens: op?.lens ?? null,
      lenses: lensesByThread.get(r.id) ?? [],
    };
  });

  const filtered = Boolean(filters.type || filters.lens || filters.sort !== 'active');
  const newThreadHref = `/projects/${project.slug}/t/new`;
  const nextCursor = hasMore ? encodeCursor(cursorFor(filters.sort, pageRows[pageRows.length - 1])) : null;

  return (
    <section aria-labelledby="discussion-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="discussion-heading" className="font-heading text-xl font-semibold">
          Discussion
        </h2>
        <Link
          href={userId ? newThreadHref : `/login?next=${encodeURIComponent(newThreadHref)}`}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="size-4" aria-hidden />
          Start a thread
        </Link>
      </div>

      <div className="mt-4">
        <ThreadFiltersBar slug={project.slug} filters={filters} presentLenses={presentLenses} />
      </div>

      {summaries.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-border bg-card/30 px-6 py-10 text-center">
          <Sparkles className="mx-auto size-6 text-primary" aria-hidden />
          {filtered ? (
            <>
              <p className="mt-3 font-medium">No threads match these filters.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try another lens or type, or{' '}
                <Link
                  href={threadListHref(project.slug, { type: null, lens: null, sort: 'active' })}
                  className="text-primary hover:underline"
                >
                  clear the filters
                </Link>
                .
              </p>
            </>
          ) : (
            <>
              <p className="mt-3 font-medium">Nobody has spoken yet. Start the first thread.</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                A lens is your professional angle: law, design, code, care, funding. Ask a question or
                share what you see from where you stand.
              </p>
              <Link
                href={userId ? newThreadHref : `/login?next=${encodeURIComponent(newThreadHref)}`}
                className="mt-4 inline-flex min-h-10 items-center rounded-xl border border-border/70 px-4 text-sm font-medium hover:border-primary/40 hover:bg-muted"
              >
                Add your lens
              </Link>
            </>
          )}
        </div>
      ) : (
        <ul className="mt-5 space-y-2.5" aria-label="Threads">
          {summaries.map((t) => (
            <ThreadRow key={t.id} thread={t} slug={project.slug} />
          ))}
        </ul>
      )}

      {(nextCursor || filters.cursor) && (
        <nav aria-label="Thread pages" className="mt-6 flex items-center justify-between text-sm">
          {filters.cursor ? (
            <Link
              href={threadListHref(project.slug, filters)}
              className="min-h-10 py-2 text-primary hover:underline"
            >
              Back to newest
            </Link>
          ) : (
            <span />
          )}
          {nextCursor && (
            <Link
              href={threadListHref(project.slug, filters, { cursor: nextCursor })}
              className="min-h-10 rounded-xl border border-border/70 px-4 py-2 font-medium hover:border-primary/40 hover:bg-muted"
            >
              Older threads
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
