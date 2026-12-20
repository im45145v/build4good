import { cn } from 'cn';

// Six lens-coloured facets (a gem / hexagon seen from above) with a sprout on top:
// many disciplines, one idea, growing. Hues come from lib/disciplines.ts families.
const FACETS = [28, 215, 330, 150, 262, 45];

function hexPoint(i: number, r = 9, cx = 12, cy = 14.5) {
  const a = ((60 * i - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
}

export function Logo({ className, mono = false }: { className?: string; mono?: boolean }) {
  const c = [12, 14.5] as const;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {FACETS.map((h, i) => {
        const [x0, y0] = hexPoint(i);
        const [x1, y1] = hexPoint(i + 1);
        return (
          <path
            key={h}
            d={`M${c[0]} ${c[1]}L${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}Z`}
            fill={mono ? 'currentColor' : undefined}
            fillOpacity={mono ? 0.35 + (i % 3) * 0.22 : undefined}
            style={mono ? undefined : ({ ['--lens-h' as string]: h } as React.CSSProperties)}
            className={mono ? undefined : 'lens-fill'}
            stroke="var(--background)"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        );
      })}
      <path d="M12 5.6V3.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="text-foreground" />
      <path d="M12 4.3C12 2.7 13.1 1.5 15.2 1.4C15.2 3.2 14.2 4.3 12 4.3Z" fill="currentColor" className="text-foreground" />
      <path d="M12 5C12 3.9 11.2 3.2 9.6 3.2C9.6 4.5 10.3 5 12 5Z" fill="currentColor" className="text-foreground" />
    </svg>
  );
}

/** "build4good" set in the display serif. Weight does the work; no colour tricks. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn('font-display text-[1.3rem] leading-none tracking-tight', className)}
      style={{ fontWeight: 620, fontVariationSettings: '"SOFT" 100, "WONK" 1, "opsz" 36' }}
    >
      build<span className="t-num" style={{ fontWeight: 700 }}>4</span>good
    </span>
  );
}

export function BrandLockup({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <Logo className={cn('size-8', markClassName)} />
      <Wordmark />
    </span>
  );
}
