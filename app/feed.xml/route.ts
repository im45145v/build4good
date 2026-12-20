import { createPublicClient } from '@/lib/supabase/public';
import { siteUrl } from '@/lib/site';

// Dynamic on Workers (no ISR cache binding); CDN caching via Cache-Control below.
export const dynamic = 'force-dynamic';

function esc(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET() {
  const base = siteUrl();
  let rows: { slug: string; title: string; summary: string; created_at: string }[] = [];
  try {
    const { data } = await createPublicClient()
      .from('projects')
      .select('slug, title, summary, created_at')
      .order('created_at', { ascending: false })
      .limit(30);
    rows = data ?? [];
  } catch {
    rows = [];
  }

  const items = rows
    .map((p) => {
      const url = `${base}/projects/${encodeURIComponent(p.slug)}`;
      return `    <item>
      <title>${esc(p.title)}</title>
      <link>${esc(url)}</link>
      <guid isPermaLink="true">${esc(url)}</guid>
      <pubDate>${new Date(p.created_at).toUTCString()}</pubDate>
      <description>${esc(p.summary)}</description>
    </item>`;
    })
    .join('\n');

  const lastBuild = rows[0] ? new Date(rows[0].created_at) : new Date();
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>build4good — latest ideas</title>
    <link>${esc(base)}</link>
    <description>Newest social-impact software ideas on build4good.</description>
    <language>en</language>
    <lastBuildDate>${lastBuild.toUTCString()}</lastBuildDate>
    <atom:link href="${esc(base)}/feed.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600',
    },
  });
}
