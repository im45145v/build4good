// Pure helpers for /search (kept free of server imports so they are unit-testable).

export const SEARCH_KINDS = ['all', 'project', 'thread', 'post', 'need', 'person'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const KIND_LABELS: Record<Exclude<SearchKind, 'all'>, { singular: string; plural: string }> = {
  project: { singular: 'Idea', plural: 'Ideas' },
  thread: { singular: 'Thread', plural: 'Threads' },
  post: { singular: 'Reply', plural: 'Replies' },
  need: { singular: 'Need', plural: 'Needs' },
  person: { singular: 'Person', plural: 'People' },
};

export const SEARCH_PAGE_SIZE = 20;
/** search_all caps the offset at 200 server-side. */
export const SEARCH_MAX_PAGE = 10;
export const SEARCH_MAX_QUERY = 200;

export type SearchInput = {
  q: string;
  kind: SearchKind;
  page: number;
  limit: number;
  offset: number;
  kinds: string[] | null;
};

/** Collapse whitespace, strip control characters and cap the length. */
export function normalizeQuery(raw: string | string[] | undefined | null): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SEARCH_MAX_QUERY);
}

export function parseSearchInput(sp: {
  q?: string | string[];
  kind?: string | string[];
  page?: string | string[];
}): SearchInput {
  const q = normalizeQuery(sp.q);
  const rawKind = Array.isArray(sp.kind) ? sp.kind[0] : sp.kind;
  const kind = (SEARCH_KINDS as readonly string[]).includes(rawKind ?? '') ? (rawKind as SearchKind) : 'all';
  const rawPage = Number.parseInt((Array.isArray(sp.page) ? sp.page[0] : sp.page) ?? '1', 10);
  const page = Math.min(SEARCH_MAX_PAGE, Math.max(1, Number.isFinite(rawPage) ? rawPage : 1));
  // For the grouped "all" view the RPC already limits each branch; we ask for a
  // generous page and group client-side. Per-kind views page normally.
  const limit = kind === 'all' ? 40 : SEARCH_PAGE_SIZE;
  return {
    q,
    kind,
    page: kind === 'all' ? 1 : page,
    limit,
    offset: kind === 'all' ? 0 : (page - 1) * SEARCH_PAGE_SIZE,
    kinds: kind === 'all' ? null : [kind],
  };
}

export function searchHref(q: string, kind: SearchKind = 'all', page = 1): string {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (kind !== 'all') params.set('kind', kind);
  if (page > 1) params.set('page', String(page));
  const s = params.toString();
  return s ? `/search?${s}` : '/search';
}

export type Segment = { text: string; mark: boolean };

/**
 * ts_headline wraps matches in <b>..</b>. Turn that into safe segments (React
 * escapes the text; no HTML is ever injected). Any other angle brackets stay literal.
 */
export function highlightSegments(snippet: string | null | undefined): Segment[] {
  if (!snippet) return [];
  const out: Segment[] = [];
  const re = /<b>([\s\S]*?)<\/b>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(snippet))) {
    if (m.index > last) out.push({ text: snippet.slice(last, m.index), mark: false });
    out.push({ text: m[1], mark: true });
    last = m.index + m[0].length;
  }
  if (last < snippet.length) out.push({ text: snippet.slice(last), mark: false });
  return out.map((s) => ({ ...s, text: s.text.replace(/<\/?b>/g, '') })).filter((s) => s.text.length > 0);
}

export type SearchHit = {
  kind: string;
  id: string;
  project_id: string | null;
  project_slug: string | null;
  title: string;
  snippet: string | null;
  rank: number;
  created_at: string;
};

export function hitHref(hit: Pick<SearchHit, 'kind' | 'id' | 'project_slug' | 'title'>, handleForPerson?: string | null): string {
  const slug = hit.project_slug ? encodeURIComponent(hit.project_slug) : null;
  switch (hit.kind) {
    case 'project':
      return slug ? `/projects/${slug}` : '/';
    case 'thread':
      return slug ? `/projects/${slug}/t/${hit.id}` : '/';
    case 'post':
      return slug ? `/projects/${slug}?post=${hit.id}` : '/';
    case 'need':
      return slug ? `/projects/${slug}?tab=needs&need=${hit.id}` : '/needs';
    case 'person':
      return handleForPerson ? `/u/${encodeURIComponent(handleForPerson)}` : `/people?q=${encodeURIComponent(hit.title)}`;
    default:
      return '/';
  }
}

export function groupHits(hits: SearchHit[]): { kind: Exclude<SearchKind, 'all'>; hits: SearchHit[] }[] {
  const order: Exclude<SearchKind, 'all'>[] = ['project', 'thread', 'need', 'post', 'person'];
  return order
    .map((kind) => ({ kind, hits: hits.filter((h) => h.kind === kind) }))
    .filter((g) => g.hits.length > 0);
}
