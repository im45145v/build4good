import { createPublicClient } from '@/lib/supabase/public';
import { siteUrl } from '@/lib/site';

// Dynamic on Workers (no ISR cache binding); CDN caching via Cache-Control below.
export const dynamic = 'force-dynamic';

// /feed.xml                 newest ideas (default)
// /feed.xml?type=threads    newest public threads across all ideas
// /feed.xml?idea=<slug>     threads of one idea (type is implied)

function esc(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

type Item = { title: string; url: string; date: string; description: string; category?: string };

function render(opts: { title: string; description: string; self: string; link: string; items: Item[] }): Response {
  const items = opts.items
    .map(
      (i) => `    <item>
      <title>${esc(i.title)}</title>
      <link>${esc(i.url)}</link>
      <guid isPermaLink="true">${esc(i.url)}</guid>
      <pubDate>${new Date(i.date).toUTCString()}</pubDate>${i.category ? `\n      <category>${esc(i.category)}</category>` : ''}
      <description>${esc(i.description)}</description>
    </item>`
    )
    .join('\n');
  const last = opts.items[0] ? new Date(opts.items[0].date) : new Date();
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(opts.title)}</title>
    <link>${esc(opts.link)}</link>
    <description>${esc(opts.description)}</description>
    <language>en</language>
    <lastBuildDate>${last.toUTCString()}</lastBuildDate>
    <atom:link href="${esc(opts.self)}" rel="self" type="application/rss+xml" />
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

const THREAD_LABEL: Record<string, string> = {
  discussion: 'Discussion', question: 'Question', critique_request: 'Critique request',
  expert_wanted: 'Expert wanted', resource: 'Resource', update: 'Update', retro: 'Retro',
};

export async function GET(request: Request) {
  const base = siteUrl();
  const params = new URL(request.url).searchParams;
  const idea = (params.get('idea') ?? '').slice(0, 120);
  const type = params.get('type') === 'threads' || idea ? 'threads' : 'ideas';
  const db = createPublicClient();

  if (type === 'threads') {
    let items: Item[] = [];
    let ideaTitle: string | null = null;
    try {
      let query = db
        .from('threads')
        .select('id, title, type, created_at, projects!inner(slug, title)')
        .is('hidden_at', null)
        .is('deleted_at', null)
        .eq('is_legacy', false)
        .order('created_at', { ascending: false })
        .limit(40);
      if (idea) query = query.eq('projects.slug', idea);
      const { data } = await query;
      type Row = { id: string; title: string; type: string; created_at: string; projects: { slug: string; title: string } | { slug: string; title: string }[] | null };
      items = ((data ?? []) as unknown as Row[]).flatMap((t) => {
        const p = Array.isArray(t.projects) ? t.projects[0] : t.projects;
        if (!p) return [];
        ideaTitle = p.title;
        return [{
          title: t.title,
          url: `${base}/projects/${encodeURIComponent(p.slug)}/t/${t.id}`,
          date: t.created_at,
          category: THREAD_LABEL[t.type] ?? t.type,
          description: `${THREAD_LABEL[t.type] ?? 'Thread'} on ${p.title}`,
        }];
      });
    } catch {
      items = [];
    }
    const self = idea ? `${base}/feed.xml?idea=${encodeURIComponent(idea)}` : `${base}/feed.xml?type=threads`;
    return render({
      title: idea && ideaTitle ? `build4good — ${ideaTitle}: threads` : 'build4good — latest threads',
      description: idea ? 'New threads on this idea.' : 'Newest public discussion threads across ideas on build4good.',
      self,
      link: idea ? `${base}/projects/${encodeURIComponent(idea)}` : base,
      items,
    });
  }

  let rows: { slug: string; title: string; summary: string; created_at: string }[] = [];
  try {
    const { data } = await db
      .from('projects')
      .select('slug, title, summary, created_at')
      .order('created_at', { ascending: false })
      .limit(30);
    rows = data ?? [];
  } catch {
    rows = [];
  }
  return render({
    title: 'build4good — latest ideas',
    description: 'Newest ideas on build4good, a workshop for ideas that help people.',
    self: `${base}/feed.xml`,
    link: base,
    items: rows.map((p) => ({
      title: p.title,
      url: `${base}/projects/${encodeURIComponent(p.slug)}`,
      date: p.created_at,
      description: p.summary,
    })),
  });
}
