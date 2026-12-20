// Central place for URLs this area links to, so routes can change in one edit.
export function ideaHref(slug: string | null | undefined): string {
  return slug ? `/projects/${encodeURIComponent(slug)}` : '/';
}
export function threadHref(slug: string | null | undefined, threadId?: string | null): string {
  return threadId && slug ? `${ideaHref(slug)}/t/${threadId}` : ideaHref(slug);
}
export function needHref(slug: string | null | undefined, needId?: string | null): string {
  return needId ? `${ideaHref(slug)}?tab=needs&need=${needId}` : `${ideaHref(slug)}?tab=needs`;
}
export function profileHref(handle: string | null | undefined): string {
  return handle ? `/u/${encodeURIComponent(handle)}` : '/me';
}
