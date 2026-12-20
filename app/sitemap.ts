import type { MetadataRoute } from 'next';
import { createPublicClient } from '@/lib/supabase/public';
import { siteUrl } from '@/lib/site';

// Dynamic on Workers (no ISR cache binding); Cache-Control set in next.config.ts.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const entries: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/about`, changeFrequency: 'monthly', priority: 0.5 },
  ];

  try {
    const { data } = await createPublicClient()
      .from('projects')
      .select('slug, updated_at')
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
  return entries;
}
