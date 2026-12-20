import type { MetadataRoute } from 'next';
import { createPublicClient } from '@/lib/supabase/public';
import { siteUrl } from '@/lib/site';

// Dynamic on Workers (no ISR cache binding); Cache-Control set in next.config.ts.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const entries: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/?view=all`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/needs`, changeFrequency: 'daily', priority: 0.7 },
    { url: `${base}/people`, changeFrequency: 'daily', priority: 0.6 },
    { url: `${base}/ecosystem`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${base}/about`, changeFrequency: 'monthly', priority: 0.5 },
  ];

  const db = createPublicClient();
  try {
    // RLS hides moderated ideas from the anon role; hidden_at is also filtered for clarity.
    const { data } = await db
      .from('projects')
      .select('slug, updated_at')
      .is('hidden_at', null)
      .order('updated_at', { ascending: false })
      .limit(5000);
    for (const p of data ?? []) {
      entries.push({
        url: `${base}/projects/${encodeURIComponent(p.slug)}`,
        lastModified: p.updated_at,
        changeFrequency: 'weekly',
        priority: 0.7,
      });
    }
  } catch {
    // Return the static entries if the database is unreachable.
  }

  try {
    const { data } = await db
      .from('threads')
      .select('id, last_post_at, projects!inner(slug)')
      .is('hidden_at', null)
      .is('deleted_at', null)
      .eq('is_legacy', false)
      .order('last_post_at', { ascending: false })
      .limit(5000);
    type Row = { id: string; last_post_at: string; projects: { slug: string } | { slug: string }[] | null };
    for (const t of (data ?? []) as unknown as Row[]) {
      const p = Array.isArray(t.projects) ? t.projects[0] : t.projects;
      if (!p) continue;
      entries.push({
        url: `${base}/projects/${encodeURIComponent(p.slug)}/t/${t.id}`,
        lastModified: t.last_post_at,
        changeFrequency: 'weekly',
        priority: 0.5,
      });
    }
  } catch {
    // Threads are optional in the sitemap.
  }
  return entries;
}
