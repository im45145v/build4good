import * as React from "react"
import { cn } from "cn"

type Tone = "primary" | "success" | "marker" | "danger"
const FILL: Record<Tone, string> = {
  primary: "bg-primary",
  success: "bg-success",
  marker: "bg-marker",
  danger: "bg-destructive",
}

/** Horizontal progress bar. Always pass `label` (visible or not) for screen readers. */
function ProgressBar({
  value,
  max = 100,
  label,
  tone = "primary",
  size = "md",
  className,
}: {
  value: number
  max?: number
  label: string
  tone?: Tone
  size?: "sm" | "md"
  className?: string
}) {
  const pct = Math.max(0, Math.min(100, (value / (max || 1)) * 100))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn("w-full overflow-hidden rounded-full bg-sunken ring-1 ring-inset ring-border", size === "sm" ? "h-1.5" : "h-2.5", className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-500", FILL[tone])} style={{ width: `${pct}%` }} />
    </div>
  )
}

/** Stepped meter ("3 of 5 upvotes"): discrete segments, each one a tick on the workbench rule. */
function Meter({
  value,
  steps,
  label,
  tone = "primary",
  className,
}: {
  value: number
  steps: number
  label: string
  tone?: Tone
  className?: string
}) {
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={steps} aria-valuenow={value} className={cn("flex w-full gap-1", className)}>
      {Array.from({ length: steps }, (_, i) => (
        <span key={i} className={cn("h-2 flex-1 rounded-[3px]", i < value ? FILL[tone] : "bg-sunken ring-1 ring-inset ring-border")} />
      ))}
    </div>
  )
}

/** Big serif numeral with a small label. */
function Stat({
  label,
  value,
  hint,
  icon,
  className,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <div className="flex items-center gap-1.5 text-sm text-ink-2 [&_svg]:size-4">
        {icon}
        {label}
      </div>
      <div className="font-display text-3xl font-semibold leading-none t-num" style={{ fontVariationSettings: '"SOFT" 60, "opsz" 72' }}>
        {value}
      </div>
      {hint && <div className="t-caption">{hint}</div>}
    </div>
  )
}

export { ProgressBar, Meter, Stat }
