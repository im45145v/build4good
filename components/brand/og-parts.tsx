// Building blocks for next/og images (satori: inline styles + flex only, no Tailwind, no CSS vars).
import { DISCIPLINES } from '@/lib/disciplines';

export const OG = { paper: '#f6efe1', card: '#fffaf0', ink: '#2a2118', ink2: '#6b5d4a', primary: '#3b3fa8', marker: '#f2c744', hairline: '#d9cdb6' };

const FACETS = [28, 215, 330, 150, 262, 45];

export function OgMark({ size = 64 }: { size?: number }) {
  const c = [12, 14.5];
  const pt = (i: number) => {
    const a = ((60 * i - 90) * Math.PI) / 180;
    return `${(c[0] + 9 * Math.cos(a)).toFixed(2)} ${(c[1] + 9 * Math.sin(a)).toFixed(2)}`;
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {FACETS.map((h, i) => (
        <path key={h} d={`M12 14.5L${pt(i)}L${pt(i + 1)}Z`} fill={`hsl(${h} 62% 52%)`} stroke={OG.paper} strokeWidth="1.1" strokeLinejoin="round" />
      ))}
      <path d="M12 5.6V3.2" stroke={OG.ink} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M12 4.3C12 2.7 13.1 1.5 15.2 1.4C15.2 3.2 14.2 4.3 12 4.3Z" fill={OG.ink} />
      <path d="M12 5C12 3.9 11.2 3.2 9.6 3.2C9.6 4.5 10.3 5 12 5Z" fill={OG.ink} />
    </svg>
  );
}

/** Sixteen facets in a row: the whole table. */
export function OgFacetBar({ height = 14 }: { height?: number }) {
  return (
    <div style={{ display: 'flex', width: '100%', height }}>
      {DISCIPLINES.map((d) => (
        <div key={d.slug} style={{ display: 'flex', flex: 1, background: `hsl(${d.hue} 62% 52%)` }} />
      ))}
    </div>
  );
}

export function OgFrame({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: OG.paper, color: OG.ink, fontFamily: 'Georgia, serif' }}>
      <OgFacetBar />
      <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'space-between', padding: '56px 72px 60px' }}>{children}</div>
    </div>
  );
}

export function OgBrand() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
      <OgMark size={64} />
      <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>build4good</div>
    </div>
  );
}
