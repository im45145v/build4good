export const SORTS = [
  { key: 'featured', label: 'Featured' },
  { key: 'new', label: 'New' },
  { key: 'top', label: 'Top' },
  { key: 'active', label: 'Active' },
] as const;

export type SortKey = (typeof SORTS)[number]['key'];

export type DirectoryState = {
  q?: string;
  tag?: string;
  status?: string;
  sort?: string;
  help?: string;
  layout?: string;
  page?: number;
};

export function directoryHref(
  state: DirectoryState,
  patch: Partial<DirectoryState> = {}
): string {
  const next: DirectoryState = { ...state, page: undefined, ...patch };
  const params = new URLSearchParams();
  if (next.q) params.set('q', next.q);
  if (next.tag) params.set('tag', next.tag);
  if (next.status) params.set('status', next.status);
  if (next.sort && next.sort !== 'featured') params.set('sort', next.sort);
  if (next.help) params.set('help', '1');
  if (next.layout === 'list') params.set('layout', 'list');
  if (next.page && next.page > 1) params.set('page', String(next.page));
  const query = params.toString();
  // `view=all` keeps the directory open even with no filters (the bare `/` is the home feed).
  return query ? `/?view=all&${query}` : '/?view=all';
}
