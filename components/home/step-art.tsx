import { DISCIPLINES } from '@/lib/disciplines';

/** Small spot illustrations for the "how it works" storyboard. Inline SVG, theme tokens only. */
const hue = (slug: string) => DISCIPLINES.find((d) => d.slug === slug)?.hue ?? 220;

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 120 84" role="presentation" aria-hidden className="h-auto w-full max-w-[9.5rem] text-primary">
      {children}
    </svg>
  );
}

export function StepIdeaArt() {
  return (
    <Frame>
      <rect x="22" y="14" width="76" height="56" rx="8" className="fill-card stroke-foreground/25" strokeWidth="1.2" />
      <path d="M34 30h40M34 40h52M34 50h30" className="stroke-foreground/25" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="90" cy="20" r="14" className="fill-marker" />
      <path d="M90 13v4M90 23v.5M85 20h-2M97 20h2" className="stroke-marker-foreground" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="90" cy="19" r="4" className="fill-none stroke-marker-foreground" strokeWidth="1.6" />
    </Frame>
  );
}

export function StepLensesArt() {
  const cs = [['legal', 30, 30], ['design', 60, 22], ['health', 90, 30], ['software', 45, 56], ['architecture', 78, 56]] as const;
  return (
    <Frame>
      <circle cx="60" cy="42" r="12" className="fill-primary-soft stroke-primary/50" strokeWidth="1.2" />
      {cs.map(([s, x, y]) => (
        <g key={s}>
          <path d={`M60 42L${x} ${y}`} className="stroke-foreground/20" strokeWidth="1" strokeDasharray="2 3" />
          <circle cx={x} cy={y} r="9" style={{ fill: `hsl(${hue(s)} 62% 52%)` }} />
        </g>
      ))}
    </Frame>
  );
}

export function StepTeamArt() {
  const cs = [['legal', 38], ['design', 60], ['software', 82]] as const;
  return (
    <Frame>
      <path d="M18 66q42-18 84 0" className="fill-none stroke-foreground/20" strokeWidth="1.2" />
      {cs.map(([s, x], i) => (
        <g key={s}>
          <circle cx={x} cy={38 - (i === 1 ? 6 : 0)} r="10" style={{ fill: `hsl(${hue(s)} 62% 52%)` }} />
          <path d={`M${x - 14} ${68 - (i === 1 ? 6 : 0)}q14-22 28 0z`} style={{ fill: `hsl(${hue(s)} 55% 40%)` }} opacity="0.9" />
        </g>
      ))}
    </Frame>
  );
}

export function StepBuildArt() {
  return (
    <Frame>
      <rect x="18" y="20" width="84" height="46" rx="8" className="fill-card stroke-foreground/25" strokeWidth="1.2" />
      <path d="M26 33h20M26 44h34M26 55h26" className="stroke-foreground/25" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M31 24.5l1.8 1.8 3.2-3.4" className="stroke-success" strokeWidth="0" />
      <rect x="64" y="30" width="30" height="8" rx="4" className="fill-success" opacity="0.85" />
      <rect x="64" y="42" width="30" height="8" rx="4" className="fill-primary" opacity="0.7" />
      <rect x="64" y="54" width="18" height="8" rx="4" className="fill-marker" />
    </Frame>
  );
}

export function StepShipArt() {
  return (
    <Frame>
      <path d="M60 10c14 10 20 26 16 44H44c-4-18 2-34 16-44z" className="fill-card stroke-foreground/30" strokeWidth="1.4" />
      <circle cx="60" cy="34" r="6" className="fill-primary-soft stroke-primary" strokeWidth="1.4" />
      <path d="M44 54l-10 12 14-4M76 54l10 12-14-4" className="fill-marker stroke-marker-foreground/40" strokeWidth="1" />
      <path d="M52 60q8 18 16 0" className="fill-marker" />
      <circle cx="22" cy="22" r="1.6" className="fill-primary" opacity=".5" />
      <circle cx="100" cy="30" r="1.4" className="fill-primary" opacity=".5" />
      <circle cx="96" cy="64" r="1.8" className="fill-marker" />
    </Frame>
  );
}
