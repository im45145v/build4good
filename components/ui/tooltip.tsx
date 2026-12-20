import * as React from "react"
import { cn } from "cn"

/**
 * CSS-only tooltip (shows on hover and keyboard focus, hides on Escape-free blur).
 * Wrap a focusable element. Keep it for supplementary hints; never hide essential info here.
 */
function Tooltip({
  label,
  side = "top",
  children,
  className,
}: {
  label: string
  side?: "top" | "bottom"
  children: React.ReactElement<{ "aria-describedby"?: string }>
  className?: string
}) {
  const id = React.useId()
  return (
    <span className={cn("group/tip relative inline-flex", className)}>
      {React.cloneElement(children, { "aria-describedby": id })}
      <span
        role="tooltip"
        id={id}
        className={cn(
          "pointer-events-none absolute left-1/2 z-50 w-max max-w-64 -translate-x-1/2 rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background opacity-0 shadow-md transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100",
          side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5"
        )}
      >
        {label}
      </span>
    </span>
  )
}

export { Tooltip }
