import * as React from "react"
import {
  Archive, CircleDot, GitBranchPlus, HeartHandshake, Hammer, Lightbulb, PauseCircle, Rocket, X,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"
import { LENS_CLASSES } from "@/components/brand/lens-icons"
import { STATUS_LABELS, type ProjectStatus } from "@/lib/constants"

type Tone = "neutral" | "primary" | "marker" | "success" | "warning" | "danger"

const TONES: Record<Tone, string> = {
  neutral: "border-border bg-sunken text-foreground/80",
  primary: "border-primary/25 bg-primary-soft text-primary-soft-foreground",
  marker: "border-marker/60 bg-marker-soft text-[oklch(0.38_0.07_70)] dark:text-[oklch(0.9_0.1_88)]",
  success: "border-success/30 bg-success-soft text-success",
  warning: "border-warning/35 bg-warning-soft text-warning",
  danger: "border-destructive/30 bg-danger-soft text-destructive",
}

/** Generic chip. `onRemove` adds an x button (client handler required). */
function Chip({
  tone = "neutral",
  icon,
  onRemove,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & { tone?: Tone; icon?: React.ReactNode; onRemove?: () => void }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 [&_svg]:size-3.5", TONES[tone], className)}
      {...props}
    >
      {icon}
      {children}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label="Remove" className="-mr-1 rounded-full p-0.5 hover:bg-foreground/10">
          <X aria-hidden />
        </button>
      )}
    </span>
  )
}

/** Hash-style topic tag: quieter than a chip, reads as a label on a paper tab. */
function Tag({ className, children, ...props }: React.ComponentProps<"span">) {
  return (
    <span className={cn("inline-flex items-center rounded-md border border-dashed border-input px-1.5 py-0.5 text-xs text-ink-2", className)} {...props}>
      <span aria-hidden className="mr-0.5 text-ink-3">#</span>
      {children}
    </span>
  )
}

// Every status has its own icon AND hue so colour is never the only signal.
const STATUS: Record<ProjectStatus, { hue: number; Icon: LucideIcon; solid?: boolean; dashed?: boolean; hint: string }> = {
  idea: { hue: 45, Icon: Lightbulb, hint: "Just an idea so far" },
  "needs-repo": { hue: 255, Icon: GitBranchPlus, hint: "Enough interest: needs a repository" },
  active: { hue: 150, Icon: Hammer, hint: "A team is building it" },
  sponsored: { hue: 330, Icon: HeartHandshake, hint: "Has a sponsor" },
  shipped: { hue: 178, Icon: Rocket, solid: true, hint: "Shipped and in use" },
  paused: { hue: 28, Icon: PauseCircle, hint: "On hold" },
  archived: { hue: 220, Icon: Archive, dashed: true, hint: "Archived" },
}

function StatusPill({ status, size = "sm", className }: { status: string; size?: "sm" | "md"; className?: string }) {
  const s = STATUS[status as ProjectStatus]
  const label = STATUS_LABELS[status as ProjectStatus] ?? status
  const Icon = s?.Icon ?? CircleDot
  return (
    <span
      title={s?.hint}
      style={{ ["--lens-h" as string]: s?.hue ?? 220 } as React.CSSProperties}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold",
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm",
        s?.solid
          ? "border-transparent bg-[hsl(var(--lens-h)_60%_28%)] text-white dark:bg-[hsl(var(--lens-h)_65%_78%)] dark:text-[hsl(var(--lens-h)_50%_12%)]"
          : LENS_CLASSES,
        s?.dashed && "border-dashed",
        className
      )}
    >
      <Icon aria-hidden className={size === "sm" ? "size-3.5" : "size-4"} />
      {label}
    </span>
  )
}

export { Chip, Tag, StatusPill }
