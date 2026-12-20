import { ImageResponse } from 'next/og';
import { OG, OgBrand, OgFrame } from '@/components/brand/og-parts';

export const alt = 'build4good: a workshop for ideas that help people';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const LENSES: { label: string; hue: number }[] = [
  { label: 'Law', hue: 262 },
  { label: 'Architecture', hue: 28 },
  { label: 'Design', hue: 330 },
  { label: 'Code', hue: 215 },
  { label: 'Health', hue: 350 },
  { label: 'Community', hue: 10 },
  { label: 'Data', hue: 190 },
  { label: 'Funding', hue: 60 },
];

const STEPS = ['Idea', 'Lenses weigh in', 'Team forms', 'Build', 'Ship'];

export default async function Image() {
  return new ImageResponse(
    (
      <OgFrame>
        <OgBrand />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 30 }}>
          <div style={{ display: 'flex', fontSize: 82, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2, maxWidth: 1020 }}>
            One idea. Every discipline around the table.
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {LENSES.map((l) => (
              <div
                key={l.label}
                style={{
                  display: 'flex',
                  padding: '8px 22px',
                  borderRadius: 999,
                  fontSize: 28,
                  fontWeight: 600,
                  background: `hsl(${l.hue} 70% 92%)`,
                  color: `hsl(${l.hue} 55% 28%)`,
                  border: `2px solid hsl(${l.hue} 55% 32% / 0.35)`,
                }}
              >
                {l.label}
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 28, color: OG.ink2 }}>
          {STEPS.map((s, i) => (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span>{s}</span>
              {i < STEPS.length - 1 && <span style={{ color: OG.primary }}>›</span>}
            </div>
          ))}
        </div>
      </OgFrame>
    ),
    { ...size }
  );
}
