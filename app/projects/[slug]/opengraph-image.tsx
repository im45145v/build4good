import { ImageResponse } from 'next/og';
import { OG, OgBrand, OgFrame } from '@/components/brand/og-parts';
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
      <OgFrame>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <OgBrand />
          {status && (
            <div style={{ display: 'flex', fontSize: 28, fontWeight: 600, padding: '8px 24px', borderRadius: 999, background: OG.primary, color: '#fff' }}>
              {status}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ display: 'flex', fontSize: 70, fontWeight: 700, lineHeight: 1.05, letterSpacing: -1.5 }}>
            {title.length > 70 ? `${title.slice(0, 67)}…` : title}
          </div>
          <div style={{ display: 'flex', fontSize: 30, color: OG.ink2, lineHeight: 1.35 }}>
            {summary.length > 170 ? `${summary.slice(0, 167)}…` : summary}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 12 }}>
            {tags.map((t) => (
              <div key={t} style={{ display: 'flex', fontSize: 24, padding: '6px 18px', borderRadius: 10, background: OG.card, border: `2px dashed ${OG.hairline}`, color: OG.ink }}>
                #{t}
              </div>
            ))}
          </div>
          {project && (
            <div style={{ display: 'flex', fontSize: 36, fontWeight: 700, color: OG.primary }}>
              ▲ {project.upvote_count}
            </div>
          )}
        </div>
      </OgFrame>
    ),
    { ...size }
  );
}
