import { cn } from 'cn';
import { getDiscipline } from '@/lib/disciplines';

/** Small deterministic string hash (FNV-1a) -> unsigned 32-bit. */
function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function initials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = Array.from(parts[0])[0] ?? '';
  const last = parts.length > 1 ? (Array.from(parts[parts.length - 1])[0] ?? '') : '';
  return (first + last).toUpperCase();
}

export type AvatarProps = {
  /** Stable seed: user id or handle. Same seed always gives the same avatar. */
  seed: string;
  name?: string | null;
  src?: string | null;
  /** Primary lens slug: draws a lens-coloured ring. */
  lens?: string | null;
  size?: number;
  className?: string;
  showInitials?: boolean;
};

/**
 * Generative avatar: gradient + geometric pattern derived from `seed`, initials on top, the photo
 * (if any) layered above. A broken image leaves the generated art visible (alt="" renders nothing).
 */
export function Avatar({ seed, name, src, lens, size = 36, className, showInitials = true }: AvatarProps) {
  const h = hash(seed || name || 'anon');
  const h1 = h % 360;
  const h2 = (h1 + 38 + ((h >>> 9) % 70)) % 360;
  const pattern = (h >>> 17) % 4;
  const rot = (h >>> 5) % 360;
  const text = initials(name);
  const ring = lens ? getDiscipline(lens).hue : null;

  return (
    <span
      role={name ? 'img' : undefined}
      aria-label={name ? name : undefined}
      aria-hidden={name ? undefined : true}
      className={cn('relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full text-white', className)}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(${rot}deg, hsl(${h1} 52% 40%), hsl(${h2} 58% 50%))`,
        boxShadow: ring != null ? `0 0 0 2px var(--card), 0 0 0 ${size >= 56 ? 4 : 3}px hsl(${ring} 62% 52%)` : 'inset 0 0 0 1px oklch(1 0 0 / 0.18)',
        fontSize: size * 0.38,
        fontWeight: 650,
        letterSpacing: '0.02em',
      }}
    >
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
        {pattern === 0 && (
          <>
            <circle cx="30" cy="10" r="14" fill="#fff" opacity="0.16" />
            <circle cx="8" cy="34" r="10" fill="#000" opacity="0.14" />
          </>
        )}
        {pattern === 1 && (
          <>
            <path d="M-2 28 Q 12 16 24 26 T 46 20 V46 H-2Z" fill="#fff" opacity="0.16" />
            <path d="M-2 36 Q 14 28 26 34 T 46 32 V46 H-2Z" fill="#000" opacity="0.14" />
          </>
        )}
        {pattern === 2 && (
          <>
            <path d="M20 -4 L44 20 L20 44 L-4 20Z" fill="#fff" opacity="0.14" />
            <path d="M20 8 L32 20 L20 32 L8 20Z" fill="#000" opacity="0.13" />
          </>
        )}
        {pattern === 3 && (
          <g fill="#fff" opacity="0.2">
            {[0, 1, 2, 3, 4].map((r) =>
              [0, 1, 2, 3, 4].map((c) => (
                <circle key={`${r}-${c}`} cx={4 + c * 8} cy={4 + r * 8} r={(r + c) % 2 ? 1.2 : 2} />
              ))
            )}
          </g>
        )}
      </svg>
      {showInitials && text && size >= 24 && <span className="relative drop-shadow-[0_1px_1px_rgb(0_0_0/0.3)]">{text}</span>}
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />
      )}
    </span>
  );
}

export type AvatarStackPerson = Omit<AvatarProps, 'size' | 'className'>;

/** Overlapping avatars with a "+N" chip. */
export function AvatarStack({
  people,
  max = 4,
  size = 28,
  className,
}: {
  people: AvatarStackPerson[];
  max?: number;
  size?: number;
  className?: string;
}) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <span className={cn('inline-flex items-center', className)}>
      {shown.map((p, i) => (
        <span
          key={`${p.seed}-${i}`}
          className="rounded-full ring-2 ring-card"
          style={{ marginLeft: i === 0 ? 0 : -size * 0.28, zIndex: shown.length - i, position: 'relative' }}
        >
          <Avatar {...p} size={size} lens={null} />
        </span>
      ))}
      {extra > 0 && (
        <span
          style={{ height: size, minWidth: size, marginLeft: -size * 0.28, fontSize: size * 0.36 }}
          className="relative inline-flex items-center justify-center rounded-full bg-muted px-1.5 font-semibold text-muted-foreground ring-2 ring-card t-num"
        >
          +{extra}
        </span>
      )}
    </span>
  );
}
