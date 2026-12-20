import * as React from "react"
import { cn } from "cn"

// Inline, theme-aware spot illustrations (ink line + paper fills + lens colour accents).
// Pure SVG: server-renderable, ~1-2 KB each, no external assets. Decorative by default (aria-hidden).

type P = { className?: string; title?: string }
const L = (h: number) => ({ ["--lens-h" as string]: h }) as React.CSSProperties

function Svg({ className, title, children }: P & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 240 180"
      fill="none"
      className={cn("h-auto w-full max-w-[15rem]", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {title && <title>{title}</title>}
      <ellipse cx="120" cy="164" rx="86" ry="6" className="fill-foreground/8" />
      {children}
    </svg>
  )
}

const ink = "stroke-foreground"

/** A pinboard waiting for its first conversation. */
export function EmptyThreadsArt(p: P) {
  return (
    <Svg {...p}>
      <rect x="28" y="22" width="184" height="128" rx="14" className={cn("fill-sunken", ink)} strokeWidth="2" />
      <g strokeWidth="2">
        <g transform="rotate(-4 78 64)">
          <rect x="46" y="42" width="66" height="44" rx="8" className={cn("fill-card", ink)} />
          <path d="M60 58h38M60 68h24" className="stroke-foreground/45" />
          <path d="M60 86l-6 10 14-10" className={cn("fill-card", ink)} />
          <circle cx="79" cy="42" r="4.5" style={L(262)} className="lens-fill stroke-foreground" />
        </g>
        <g transform="rotate(3 160 60)">
          <rect x="124" y="36" width="64" height="46" rx="8" className={cn("fill-marker", ink)} />
          <path d="M136 52h40M136 62h28" className="stroke-marker-foreground/60" />
          <circle cx="156" cy="36" r="4.5" style={L(215)} className="lens-fill stroke-foreground" />
        </g>
        <g>
          <rect x="62" y="102" width="116" height="34" rx="9" className="stroke-foreground/55" strokeDasharray="4 6" />
          <path d="M120 112v14M113 119h14" className="stroke-primary" strokeWidth="2.5" />
        </g>
      </g>
    </Svg>
  )
}

/** Index cards on a table, one still blank. */
export function EmptyNeedsArt(p: P) {
  return (
    <Svg {...p}>
      <g strokeWidth="2">
        <g transform="rotate(-8 80 90)">
          <rect x="34" y="54" width="86" height="60" rx="8" className={cn("fill-card", ink)} />
          <rect x="34" y="54" width="86" height="14" rx="8" style={L(330)} className="lens-fill stroke-foreground" />
          <path d="M46 84h48M46 96h30" className="stroke-foreground/40" />
        </g>
        <g transform="rotate(5 150 84)">
          <rect x="104" y="44" width="92" height="64" rx="8" className={cn("fill-card", ink)} />
          <rect x="104" y="44" width="92" height="14" rx="8" style={L(150)} className="lens-fill stroke-foreground" />
          <path d="M116 76h52M116 88h34" className="stroke-foreground/40" />
          <circle cx="178" cy="92" r="8" className="fill-marker stroke-foreground" />
          <path d="M174.5 92l2.5 2.5 4.5-5" className="stroke-marker-foreground" />
        </g>
        <g transform="rotate(-2 120 130)">
          <rect x="68" y="108" width="104" height="44" rx="9" className="fill-card/60 stroke-foreground/55" strokeDasharray="4 6" />
          <path d="M120 120v20M110 130h20" className="stroke-primary" strokeWidth="2.5" />
        </g>
      </g>
    </Svg>
  )
}

/** A table with seats still open: avatars in lens colours around an empty place. */
export function EmptyPeopleArt(p: P) {
  const hues = [28, 215, 330, 150, 262, 45]
  return (
    <Svg {...p}>
      <circle cx="120" cy="86" r="52" className="fill-sunken stroke-foreground/25" strokeWidth="1.5" strokeDasharray="2 6" />
      {hues.map((h, i) => {
        const a = ((i * 60 - 90) * Math.PI) / 180
        const x = 120 + 52 * Math.cos(a)
        const y = 86 + 52 * Math.sin(a)
        const open = i === 4
        return open ? (
          <circle key={h} cx={x} cy={y} r="14" className="fill-card stroke-foreground/55" strokeWidth="2" strokeDasharray="3 5" />
        ) : (
          <g key={h}>
            <circle cx={x} cy={y} r="14" style={L(h)} className="lens-fill stroke-foreground" strokeWidth="2" />
            <circle cx={x} cy={y - 3} r="4" className="fill-card/90 stroke-none" />
            <path d={`M${x - 7} ${y + 8}a7 6 0 0 1 14 0`} className="fill-card/90 stroke-none" />
          </g>
        )
      })}
      <circle cx="120" cy="86" r="18" className="fill-marker stroke-foreground" strokeWidth="2" />
      <path d="M114 82a6 6 0 1 1 8.5 5.4c-1.7.9-2.5 1.7-2.5 3.6M120 97v.5" className="stroke-marker-foreground" strokeWidth="2.4" />
    </Svg>
  )
}

/** A magnifier over a sheet: nothing matched. */
export function NoResultsArt(p: P) {
  return (
    <Svg {...p}>
      <g strokeWidth="2">
        <rect x="52" y="28" width="104" height="124" rx="10" className={cn("fill-card", ink)} />
        <path d="M68 52h56M68 66h72M68 80h40" className="stroke-foreground/30" />
        <path d="M68 126h30" className="stroke-foreground/30" />
        <circle cx="146" cy="96" r="32" className="fill-primary-soft/70 stroke-foreground" strokeWidth="2.5" />
        <path d="M169 119l26 26" className="stroke-foreground" strokeWidth="9" />
        <path d="M169 119l26 26" className="stroke-primary" strokeWidth="4" />
        <path d="M134 84l24 24M158 84l-24 24" style={L(350)} className="lens-stroke" strokeWidth="3.5" />
      </g>
    </Svg>
  )
}

/** A gem with a cracked-off facet: something went wrong. */
export function ErrorArt(p: P) {
  const hues = [28, 215, 330, 150, 262, 45]
  const c = [112, 92]
  const pt = (i: number, r = 50) => {
    const a = ((60 * i - 90) * Math.PI) / 180
    return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]
  }
  return (
    <Svg {...p}>
      <g strokeWidth="2">
        {hues.map((h, i) => {
          if (i === 1) return null
          const [x0, y0] = pt(i)
          const [x1, y1] = pt(i + 1)
          return <path key={h} d={`M${c[0]} ${c[1]}L${x0} ${y0}L${x1} ${y1}Z`} style={L(h)} className="lens-fill stroke-card" strokeWidth="3" />
        })}
        {(() => {
          const [x0, y0] = pt(1)
          const [x1, y1] = pt(2)
          return (
            <path
              d={`M${c[0]} ${c[1]}L${x0} ${y0}L${x1} ${y1}Z`}
              transform="translate(50 -14) rotate(18 150 80)"
              style={L(215)}
              className="lens-fill stroke-card opacity-80"
              strokeWidth="3"
            />
          )
        })()}
        <path d="M112 92l-6 14 9 8-4 16" className="stroke-foreground" strokeWidth="2.5" />
        <path d="M200 38l8 8M208 38l-8 8M34 60l6 6M40 60l-6 6" className="stroke-foreground/55" />
        <circle cx="196" cy="128" r="3" className="fill-marker stroke-foreground" />
      </g>
    </Svg>
  )
}
