import { cn } from 'cn';
import { DISCIPLINES, getDiscipline } from '@/lib/disciplines';
import { LensIcon, lensStyle } from './lens-icons';

const uniqueKnown = (slugs: (string | null | undefined)[]) => [
  ...new Set(slugs.filter((s): s is string => Boolean(s))),
];

/** Icon in a tinted circle. Sizes are px so it stays crisp next to text. */
export function LensGlyph({
  slug,
  size = 32,
  solid = false,
  className,
}: {
  slug: string | null | undefined;
  size?: number;
  solid?: boolean;
  className?: string;
}) {
  const d = getDiscipline(slug);
  return (
    <span
      style={{ ...lensStyle(slug), width: size, height: size }}
      title={d.label}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full border',
        solid
          ? 'border-transparent bg-[hsl(var(--lens-h)_55%_32%)] text-white dark:bg-[hsl(var(--lens-h)_70%_80%)] dark:text-[hsl(var(--lens-h)_45%_12%)]'
          : 'bg-[hsl(var(--lens-h)_70%_94%)] text-[hsl(var(--lens-h)_55%_32%)] border-[hsl(var(--lens-h)_55%_32%/0.3)] dark:bg-[hsl(var(--lens-h)_40%_18%)] dark:text-[hsl(var(--lens-h)_70%_80%)] dark:border-[hsl(var(--lens-h)_70%_80%/0.3)]',
        className
      )}
    >
      <LensIcon slug={slug} className="size-[52%]" />
      <span className="sr-only">{d.label}</span>
    </span>
  );
}

const RING = { card: 'ring-card', raised: 'ring-raised', background: 'ring-background', surface: 'ring-surface' } as const;
export type LensRingTone = keyof typeof RING;

/** Overlapping stack of lens glyphs: "who has weighed in", compact for rows and cards. */
export function LensDots({
  slugs,
  max = 5,
  size = 22,
  ring = 'card',
  className,
}: {
  slugs: (string | null | undefined)[];
  max?: number;
  size?: number;
  /** Colour of the separating ring: match the surface the dots sit on (e.g. `raised` in a dark island). */
  ring?: LensRingTone;
  className?: string;
}) {
  const all = uniqueKnown(slugs);
  const shown = all.slice(0, max);
  const extra = all.length - shown.length;
  if (all.length === 0) return null;
  return (
    <span
      role="img"
      aria-label={`${all.length} ${all.length === 1 ? 'lens' : 'lenses'}: ${all.map((s) => getDiscipline(s).short).join(', ')}`}
      className={cn('inline-flex items-center', className)}
    >
      {shown.map((s, i) => (
        <span
          key={s}
          aria-hidden
          style={{ ...lensStyle(s), width: size, height: size, marginLeft: i === 0 ? 0 : -size * 0.3, zIndex: shown.length - i }}
          className={cn('relative inline-flex items-center justify-center rounded-full bg-[hsl(var(--lens-h)_70%_92%)] text-[hsl(var(--lens-h)_55%_32%)] ring-2 dark:bg-[hsl(var(--lens-h)_40%_22%)] dark:text-[hsl(var(--lens-h)_70%_82%)]', RING[ring])}
        >
          <LensIcon slug={s} className="size-[55%]" />
        </span>
      ))}
      {extra > 0 && (
        <span
          aria-hidden
          style={{ height: size, minWidth: size, marginLeft: -size * 0.3 }}
          className={cn('relative inline-flex items-center justify-center rounded-full bg-muted px-1.5 text-[0.65rem] font-semibold text-muted-foreground ring-2 t-num', RING[ring])}
        >
          +{extra}
        </span>
      )}
    </span>
  );
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => {
    const t = ((a - 90) * Math.PI) / 180;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)].map((n) => n.toFixed(2));
  };
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}`;
}

/**
 * Segmented donut: one facet per discipline (16). Facets of lenses that have contributed are
 * filled with that lens colour; the rest stay as a faint track. Centre shows the count.
 * Pure SVG, server-rendered, accessible via role="img" + <title>.
 */
export function LensRing({
  slugs,
  size = 44,
  showCount = true,
  className,
}: {
  slugs: (string | null | undefined)[];
  size?: number;
  showCount?: boolean;
  className?: string;
}) {
  const have = new Set(uniqueKnown(slugs));
  const n = DISCIPLINES.length;
  const seg = 360 / n;
  const gap = Math.min(7, seg * 0.3);
  const sw = 6.5;
  const r = 50 - sw / 2 - 1;
  const count = DISCIPLINES.filter((d) => have.has(d.slug)).length;
  const names = DISCIPLINES.filter((d) => have.has(d.slug)).map((d) => d.short);
  const label = count
    ? `${count} of ${n} lenses have contributed: ${names.join(', ')}`
    : `No lenses have contributed yet (0 of ${n})`;
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={label}
      className={cn('shrink-0', className)}
    >
      <title>{label}</title>
      {DISCIPLINES.map((d, i) => {
        const on = have.has(d.slug);
        return (
          <path
            key={d.slug}
            d={arc(50, 50, r, i * seg + gap / 2, (i + 1) * seg - gap / 2)}
            fill="none"
            strokeWidth={sw}
            strokeLinecap="round"
            style={{ ['--lens-h' as string]: d.hue } as React.CSSProperties}
            className={on ? 'lens-stroke' : 'stroke-foreground/12'}
          />
        );
      })}
      {showCount && (
        <text
          x="50"
          y="50"
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-foreground t-num"
          style={{ fontSize: count > 9 ? 30 : 34, fontWeight: 650, fontFamily: 'var(--font-display)' }}
        >
          {count}
        </text>
      )}
    </svg>
  );
}

/** Row of all 16 facets as small dots: a legend / "which lenses are still missing" strip. */
export function LensCoverageStrip({
  slugs,
  className,
}: {
  slugs: (string | null | undefined)[];
  className?: string;
}) {
  const have = new Set(uniqueKnown(slugs));
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1', className)} role="img"
      aria-label={`${have.size} of ${DISCIPLINES.length} lenses covered`}>
      {DISCIPLINES.map((d) => (
        <span
          key={d.slug}
          aria-hidden
          title={d.short}
          style={{ ['--lens-h' as string]: d.hue } as React.CSSProperties}
          className={cn('size-2.5 rounded-full', have.has(d.slug) ? 'lens-solid' : 'bg-foreground/12')}
        />
      ))}
    </span>
  );
}
