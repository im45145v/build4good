import { ImageResponse } from 'next/og';

export const alt = 'build4good: a workshop for ideas that help people';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const LENSES: { label: string; fg: string; bg: string }[] = [
  { label: 'Law', fg: '#d9c4ff', bg: '#33214f' },
  { label: 'Architecture', fg: '#ffcf9e', bg: '#4a2c14' },
  { label: 'Design', fg: '#ffb8da', bg: '#4a1d36' },
  { label: 'Code', fg: '#a8c8ff', bg: '#1b2c4d' },
  { label: 'Health', fg: '#ffb3bf', bg: '#4b1c26' },
  { label: 'Community', fg: '#ffc2b0', bg: '#4a2217' },
  { label: 'Data', fg: '#9fe6ef', bg: '#143a40' },
  { label: 'Funding', fg: '#efe27a', bg: '#3f3a10' },
];

const STEPS = ['Idea', 'Lenses weigh in', 'Team forms', 'Build', 'Ship'];

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          background: 'linear-gradient(135deg, #1b1712 0%, #2a2216 100%)',
          color: '#f6efe3',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none">
            <path d="M12 21v-7.5" stroke="#e8b04a" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M12 13.5c0-3.31 2.69-6 6-6 0 3.31-2.69 6-6 6Z" stroke="#e8b04a" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M12 15.5c0-2.49-2.01-4.5-4.5-4.5 0 2.49 2.01 4.5 4.5 4.5Z" stroke="#e8b04a" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
          <div style={{ fontSize: 44, fontWeight: 700 }}>build4good</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <div style={{ fontSize: 80, fontWeight: 700, lineHeight: 1.05, maxWidth: 1000 }}>
            A workshop for ideas that help people
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {LENSES.map((l) => (
              <div
                key={l.label}
                style={{
                  display: 'flex',
                  padding: '8px 20px',
                  borderRadius: 999,
                  fontSize: 28,
                  fontWeight: 600,
                  background: l.bg,
                  color: l.fg,
                }}
              >
                {l.label}
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 28, color: '#cdbfa6' }}>
          {STEPS.map((s, i) => (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span>{s}</span>
              {i < STEPS.length - 1 && <span style={{ color: '#e8b04a' }}>›</span>}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  );
}
