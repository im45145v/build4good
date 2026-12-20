// Server-side loaders for the admin console: previews of reported / hidden items of every type.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ideaHref, profileHref, threadHref } from './links';

export type Preview = {
  type: string;
  id: string;
  title: string;
  excerpt: string;
  href: string | null;
  context: string | null;
  hidden: boolean;
  hiddenReason: string | null;
};

type Proj = { slug: string; title: string } | null;
const cut = (s: string | null | undefined, n = 280) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

const SOURCES: Record<string, { table: string; select: string; map: (r: Record<string, unknown>) => Omit<Preview, 'type' | 'id'> }> = {
  project: {
    table: 'projects',
    select: 'id, slug, title, summary, hidden_at, hidden_reason',
    map: (r) => ({
      title: String(r.title), excerpt: cut(r.summary as string), href: ideaHref(r.slug as string), context: null,
      hidden: !!r.hidden_at, hiddenReason: (r.hidden_reason as string) ?? null,
    }),
  },
  comment: {
    table: 'comments',
    select: 'id, body, hidden_at, hidden_reason, project:projects(slug, title)',
    map: (r) => ({
      title: 'Comment', excerpt: cut(r.body as string), href: ideaHref((r.project as Proj)?.slug), context: (r.project as Proj)?.title ?? null,
      hidden: !!r.hidden_at, hiddenReason: (r.hidden_reason as string) ?? null,
    }),
  },
  thread: {
    table: 'threads',
    select: 'id, title, hidden_at, hidden_reason, project:projects(slug, title)',
    map: (r) => ({
      title: String(r.title), excerpt: '', href: threadHref((r.project as Proj)?.slug, r.id as string), context: (r.project as Proj)?.title ?? null,
      hidden: !!r.hidden_at, hiddenReason: (r.hidden_reason as string) ?? null,
    }),
  },
  post: {
    table: 'posts',
    select: 'id, body, thread_id, hidden_at, hidden_reason, project:projects(slug, title)',
    map: (r) => ({
      title: 'Reply', excerpt: cut(r.body as string), href: threadHref((r.project as Proj)?.slug, r.thread_id as string),
      context: (r.project as Proj)?.title ?? null, hidden: !!r.hidden_at, hiddenReason: (r.hidden_reason as string) ?? null,
    }),
  },
  need: {
    table: 'project_needs',
    select: 'id, title, description, hidden_at, hidden_reason, project:projects(slug, title)',
    map: (r) => ({
      title: String(r.title), excerpt: cut(r.description as string), href: `${ideaHref((r.project as Proj)?.slug)}?tab=needs`,
      context: (r.project as Proj)?.title ?? null, hidden: !!r.hidden_at, hiddenReason: (r.hidden_reason as string) ?? null,
    }),
  },
  update: {
    table: 'project_updates',
    select: 'id, title, body, hidden_at, hidden_reason, project:projects(slug, title)',
    map: (r) => ({
      title: String(r.title), excerpt: cut(r.body as string), href: ideaHref((r.project as Proj)?.slug),
      context: (r.project as Proj)?.title ?? null, hidden: !!r.hidden_at, hiddenReason: (r.hidden_reason as string) ?? null,
    }),
  },
  user: {
    table: 'users',
    select: 'id, name, handle, headline, bio',
    map: (r) => ({
      title: String(r.name ?? r.handle ?? 'Member'), excerpt: cut((r.headline as string) || (r.bio as string)),
      href: profileHref(r.handle as string), context: r.handle ? `@${r.handle}` : null, hidden: false, hiddenReason: null,
    }),
  },
};

export const HIDDEN_TYPES = ['project', 'comment', 'thread', 'post', 'need', 'update'] as const;

export async function loadPreviews(
  supabase: SupabaseClient,
  items: { type: string; id: string }[]
): Promise<Map<string, Preview>> {
  const out = new Map<string, Preview>();
  const byType = new Map<string, string[]>();
  for (const it of items) byType.set(it.type, [...(byType.get(it.type) ?? []), it.id]);
  await Promise.all(
    [...byType].map(async ([type, ids]) => {
      const src = SOURCES[type];
      if (!src) return;
      const { data } = await supabase.from(src.table).select(src.select).in('id', [...new Set(ids)]);
      for (const r of (data ?? []) as unknown as Record<string, unknown>[]) {
        out.set(`${type}:${r.id}`, { type, id: String(r.id), ...src.map(r) });
      }
    })
  );
  return out;
}

export async function loadHidden(supabase: SupabaseClient, type: (typeof HIDDEN_TYPES)[number]): Promise<Preview[]> {
  const src = SOURCES[type];
  const { data } = await supabase
    .from(src.table)
    .select(src.select)
    .not('hidden_at', 'is', null)
    .order('hidden_at', { ascending: false })
    .limit(50);
  return ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => ({ type, id: String(r.id), ...src.map(r) }));
}
