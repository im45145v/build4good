import { ImageResponse } from 'next/og';
import { createPublicClient } from '@/lib/supabase/public';
import { STATUS_LABELS, type ProjectStatus } from '@/lib/constants';

export const alt = 'build4good idea';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

type Row = {
  title: string;
  summary: string;
  status: string;
  upvote_count: number;
  project_tags: { tags: { label: string } | null }[] | null;
};

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let project: Row | null = null;
  try {
    const { data } = await createPublicClient()
      .from('projects')
      .select('title, summary, status, upvote_count, project_tags(tags(label))')
      .eq('slug', slug)
      .maybeSingle();
    project = data as unknown as Row | null;
  } catch {
    project = null;
  }

  const title = project?.title ?? 'Idea not found';
  const summary = project?.summary ?? 'Browse social-impact ideas on build4good.';
  const status = project
    ? STATUS_LABELS[project.status as ProjectStatus] ?? project.status
    : null;
  const tags = (project?.project_tags ?? [])
    .map((t) => t.tags?.label)
    .filter((l): l is string => Boolean(l))
    .slice(0, 4);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 64,
          background: 'linear-gradient(135deg, #1b1712 0%, #2a2216 100%)',
          color: '#f6efe3',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', fontSize: 34, fontWeight: 700, color: '#e8b04a' }}>
            build4good
          </div>
          {status && (
            <div
              style={{
                display: 'flex',
                fontSize: 28,
                padding: '8px 22px',
                borderRadius: 999,
                border: '2px solid #e8b04a',
                color: '#e8b04a',
              }}
            >
              {status}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', fontSize: 68, fontWeight: 700, lineHeight: 1.05 }}>
            {title.length > 70 ? `${title.slice(0, 67)}…` : title}
          </div>
          <div style={{ display: 'flex', fontSize: 30, color: '#b8ab95', lineHeight: 1.3 }}>
            {summary.length > 170 ? `${summary.slice(0, 167)}…` : summary}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 12 }}>
            {tags.map((t) => (
              <div
                key={t}
                style={{
                  display: 'flex',
                  fontSize: 24,
                  padding: '6px 18px',
                  borderRadius: 999,
                  background: '#3a2f1e',
                  color: '#e9dcc3',
                }}
              >
                {t}
              </div>
            ))}
          </div>
          {project && (
            <div style={{ display: 'flex', fontSize: 34, fontWeight: 700 }}>
              ▲ {project.upvote_count}
            </div>
          )}
        </div>
      </div>
    ),
    { ...size }
  );
}
