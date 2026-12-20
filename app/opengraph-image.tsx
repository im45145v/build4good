import { ImageResponse } from 'next/og';

export const alt = 'build4good — where good ideas grow into software anyone can continue';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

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
          <svg width="72" height="72" viewBox="0 0 24 24" fill="none">
            <path d="M12 21v-7.5" stroke="#e8b04a" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M12 13.5c0-3.31 2.69-6 6-6 0 3.31-2.69 6-6 6Z" stroke="#e8b04a" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M12 15.5c0-2.49-2.01-4.5-4.5-4.5 0 2.49 2.01 4.5 4.5 4.5Z" stroke="#e8b04a" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
          <div style={{ fontSize: 48, fontWeight: 700 }}>build4good</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, maxWidth: 980 }}>
            Where good ideas grow into software anyone can continue.
          </div>
          <div style={{ fontSize: 30, color: '#b8ab95' }}>
            Social-impact ideas · upvote · build together · ship
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
