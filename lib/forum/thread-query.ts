import { THREAD_KINDS, type ThreadKind } from '@/lib/disciplines';
import { FORUM_LIMITS } from '@/lib/forum/types';

export const SORTS = ['active', 'new', 'unanswered'] as const;
export type ThreadSort = (typeof SORTS)[number];

export type Cursor = { value: string; id: string };

export type ThreadFilters = {
  type: ThreadKind | null;
  lens: string | null;
  sort: ThreadSort;
  cursor: Cursor | null;
};

type Raw = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// btoa/atob (not Buffer) so this runs unchanged on Workers and in the browser.
function b64urlEncode(text: string): string {
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(raw: string): string {
  const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
  return atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
}

export function encodeCursor(c: Cursor): string {
  return b64urlEncode(`${c.value}|${c.id}`);
}

export function decodeCursor(raw: string | undefined | null): Cursor | null {
  if (!raw || raw.length > 200) return null;
  try {
    const text = b64urlDecode(raw);
    const [value, id, ...rest] = text.split('|');
    if (rest.length || !value || !id || !UUID.test(id)) return null;
    if (Number.isNaN(Date.parse(value))) return null;
    return { value, id };
  } catch {
    return null;
  }
}

/** Parse + sanitise search params. Unknown values fall back to defaults. */
export function parseThreadFilters(sp: Raw, validLensSlugs: readonly string[]): ThreadFilters {
  const type = first(sp.type);
  const lens = first(sp.lens);
  const sort = first(sp.sort);
  return {
    type: type && (THREAD_KINDS as readonly string[]).includes(type) ? (type as ThreadKind) : null,
    lens: lens && validLensSlugs.includes(lens) ? lens : null,
    sort: sort && (SORTS as readonly string[]).includes(sort) ? (sort as ThreadSort) : 'active',
    cursor: decodeCursor(first(sp.cursor)),
  };
}

/** The column the keyset cursor pages over. */
export function sortColumn(sort: ThreadSort): 'last_post_at' | 'created_at' {
  return sort === 'active' ? 'last_post_at' : 'created_at';
}

/** PostgREST `or()` expression for "rows after the cursor" (descending order). */
export function cursorExpression(sort: ThreadSort, cursor: Cursor | null): string | null {
  if (!cursor) return null;
  const col = sortColumn(sort);
  const v = cursor.value.replace(/"/g, '');
  return `${col}.lt."${v}",and(${col}.eq."${v}",id.lt.${cursor.id})`;
}

export function cursorFor(sort: ThreadSort, row: { last_post_at: string; created_at: string; id: string }): Cursor {
  return { value: sort === 'active' ? row.last_post_at : row.created_at, id: row.id };
}

// The minimal builder surface we use, so the function is testable with a fake.
export interface ThreadQueryBuilder {
  eq(column: string, value: unknown): this;
  is(column: string, value: null): this;
  or(expr: string): this;
  order(column: string, opts: { ascending: boolean }): this;
  limit(n: number): this;
}

/**
 * Apply filters + ordering to a threads query.
 *  - `pinned`: true = only pinned, false = only unpinned, null = both
 *  - `lensId`: filter through the inner-joined posts embed (`posts!inner`)
 */
export function applyThreadFilters<Q extends ThreadQueryBuilder>(
  query: Q,
  filters: ThreadFilters,
  opts: { projectId: string; pinned: boolean | null; lensId: number | null; limit?: number }
): Q {
  let q = query.eq('project_id', opts.projectId).is('hidden_at', null).is('deleted_at', null);
  if (opts.pinned !== null) q = q.eq('pinned', opts.pinned);
  if (filters.type) q = q.eq('type', filters.type);
  if (opts.lensId !== null) q = q.eq('posts.lens_discipline_id', opts.lensId);
  if (filters.sort === 'unanswered') {
    q = q.eq('reply_count', 0).is('resolved_at', null).eq('is_legacy', false);
  }
  const expr = opts.pinned === true ? null : cursorExpression(filters.sort, filters.cursor);
  if (expr) q = q.or(expr);
  const col = sortColumn(filters.sort);
  q = q.order(col, { ascending: false }).order('id', { ascending: false });
  return q.limit(opts.limit ?? FORUM_LIMITS.PAGE_SIZE + 1);
}

/** Build a stable link back to the discussion list with changed filters. */
export function threadListHref(
  slug: string,
  filters: Pick<ThreadFilters, 'type' | 'lens' | 'sort'>,
  override: Partial<{ type: string | null; lens: string | null; sort: string | null; cursor: string | null }> = {}
): string {
  const p = new URLSearchParams();
  const type = 'type' in override ? override.type : filters.type;
  const lens = 'lens' in override ? override.lens : filters.lens;
  const sort = 'sort' in override ? override.sort : filters.sort;
  if (type) p.set('type', type);
  if (lens) p.set('lens', lens);
  if (sort && sort !== 'active') p.set('sort', sort);
  if (override.cursor) p.set('cursor', override.cursor);
  const qs = p.toString();
  return `/projects/${slug}${qs ? `?${qs}` : ''}`;
}
