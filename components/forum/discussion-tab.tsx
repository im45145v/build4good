import Link from 'next/link';
import { Plus } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { createClient } from '@/lib/supabase/server';
import ThreadFiltersBar from '@/components/forum/thread-filters';
import ThreadRow, { type ThreadParticipant, type ThreadSummary } from '@/components/forum/thread-row';
import { getDisciplineMaps, PERSON_SELECT, ALL_LENS_SLUGS } from '@/lib/forum/data';
import { previewText } from '@/lib/forum/templates';
import { personName, type PersonLite } from '@/lib/forum/types';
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
          .select(`thread_id, lens_discipline_id, author_id, author:users!posts_author_id_fkey(${PERSON_SELECT})`)
          .in('thread_id', ids)
          .is('hidden_at', null)
          .is('deleted_at', null)
          .order('created_at')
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
  const peopleByThread = new Map<string, Map<string, ThreadParticipant>>();
  type PostLens = {
    thread_id: string;
    lens_discipline_id: number | null;
    author_id: string | null;
    author: PersonLite | null;
  };
  for (const p of (lensRes.data ?? []) as unknown as PostLens[]) {
    const slug = p.lens_discipline_id != null ? maps.idToSlug.get(p.lens_discipline_id) : undefined;
    if (slug) {
      const list = lensesByThread.get(p.thread_id) ?? [];
      if (!list.includes(slug)) list.push(slug);
      lensesByThread.set(p.thread_id, list);
    }
    if (p.author_id) {
      const m = peopleByThread.get(p.thread_id) ?? new Map<string, ThreadParticipant>();
      if (!m.has(p.author_id))
        m.set(p.author_id, { id: p.author_id, name: personName(p.author), avatar_url: p.author?.avatar_url ?? null });
      peopleByThread.set(p.thread_id, m);
    }
  }

  const summaries: ThreadSummary[] = rows.map((r) => {
    const op = ops.get(r.id);
    return {
      ...r,
      author: (r as unknown as { author: ThreadRowType['author'] }).author ?? null,
      preview: previewText(op?.body ?? ''),
      opLens: op?.lens ?? null,
      lenses: lensesByThread.get(r.id) ?? [],
      participants: [...(peopleByThread.get(r.id)?.values() ?? [])].slice(0, 6),
    };
  });

  const filtered = Boolean(filters.type || filters.lens || filters.sort !== 'active');
  const newThreadHref = `/projects/${project.slug}/t/new`;
  const nextCursor = hasMore ? encodeCursor(cursorFor(filters.sort, pageRows[pageRows.length - 1])) : null;

  const startHref = userId ? newThreadHref : `/login?next=${encodeURIComponent(newThreadHref)}`;
  const total = summaries.length;

  return (
    <section aria-labelledby="discussion-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="discussion-heading" className="t-h2">
            Discussion
          </h2>
          <p className="t-caption mt-1">Each thread is a question put to the table. Answer from where you stand.</p>
        </div>
        <Link href={startHref} className={buttonVariants({ size: 'lg' })}>
          <Plus aria-hidden className="size-4" />
          Start a thread
        </Link>
      </div>

      <div className="mt-5">
        <ThreadFiltersBar slug={project.slug} filters={filters} presentLenses={presentLenses} />
      </div>

      {total === 0 ? (
        filtered ? (
          <EmptyState
            className="mt-5"
            art="no-results"
            title="No threads match these filters"
            description="Try another lens or type."
            action={
              <Link href={threadListHref(project.slug, { type: null, lens: null, sort: 'active' })} className={buttonVariants({ variant: 'outline' })}>
                Clear the filters
              </Link>
            }
          />
        ) : (
          <EmptyState
            className="mt-5"
            art="threads"
            title="Nobody has spoken yet. Start the first thread."
            description="A lens is your professional angle: law, design, code, care, funding. Ask a question or share what you see from where you stand."
            action={
              <Link href={startHref} className={buttonVariants()}>
                Add your lens
              </Link>
            }
          />
        )
      ) : (
        <ul
          className="stagger mt-5 divide-y divide-dashed divide-input overflow-hidden rounded-xl border border-border bg-card shadow-xs"
          aria-label="Threads"
        >
          {summaries.map((t) => (
            <ThreadRow key={t.id} thread={t} slug={project.slug} />
          ))}
        </ul>
      )}

      {(nextCursor || filters.cursor) && (
        <nav aria-label="Thread pages" className="mt-6 flex items-center justify-between text-sm">
          {filters.cursor ? (
            <Link href={threadListHref(project.slug, filters)} className={buttonVariants({ variant: 'ghost' })}>
              Back to newest
            </Link>
          ) : (
            <span />
          )}
          {nextCursor && (
            <Link href={threadListHref(project.slug, filters, { cursor: nextCursor })} className={buttonVariants({ variant: 'outline' })}>
              Older threads
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
