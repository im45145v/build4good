import * as React from "react"
import { cn } from "cn"
import { EmptyNeedsArt, EmptyPeopleArt, EmptyThreadsArt, ErrorArt, NoResultsArt } from "@/components/brand/illustrations"

const ART = {
  threads: EmptyThreadsArt,
  needs: EmptyNeedsArt,
  people: EmptyPeopleArt,
  "no-results": NoResultsArt,
  error: ErrorArt,
} as const

/**
 * Empty / error moments: an illustration, what's missing, and the one action to take.
 * Copy rule: say what the screen is for and invite action; errors say what happened and how to fix it.
 */
function EmptyState({
  art = "threads",
  title,
  description,
  action,
  compact = false,
  className,
}: {
  art?: keyof typeof ART
  title: string
  description?: React.ReactNode
  action?: React.ReactNode
  compact?: boolean
  className?: string
}) {
  const Art = ART[art]
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-2xl border border-dashed border-input bg-card/60 text-center",
        compact ? "px-5 py-8" : "px-6 py-12",
        className
      )}
    >
      <Art className={compact ? "max-w-[10rem]" : undefined} />
      <h3 className="t-h3 max-w-[28ch]">{title}</h3>
      {description && <p className="max-w-[52ch] text-sm text-ink-2">{description}</p>}
      {action && <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export { EmptyState }
