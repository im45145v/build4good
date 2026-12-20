"use client"

import * as React from "react"
import { TriangleAlert, X } from "lucide-react"
import { cn } from "cn"

/**
 * Modal built on the native <dialog>: focus trap, Escape and inert background come from the browser.
 * variant="sheet" slides in from the right (bottom sheet on phones). Controlled via open/onClose.
 */
function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant = "dialog",
  tone = "default",
  className,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children?: React.ReactNode
  footer?: React.ReactNode
  variant?: "dialog" | "sheet"
  /** "danger" adds a red top edge and icon for destructive confirms. */
  tone?: "default" | "danger"
  className?: string
}) {
  const ref = React.useRef<HTMLDialogElement>(null)
  const uid = React.useId()

  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose() }}
      aria-labelledby={`${uid}-t`}
      aria-describedby={description ? `${uid}-d` : undefined}
      className={cn(
        "max-sm:mb-0 max-sm:mt-auto max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:rounded-t-2xl m-auto max-h-[min(88dvh,46rem)] w-[min(92vw,34rem)] overflow-hidden rounded-2xl border border-border bg-popover p-0 text-popover-foreground shadow-xl backdrop:bg-[oklch(0.2_0.03_60/0.5)] backdrop:backdrop-blur-[2px]",
        variant === "sheet" && "mr-0 ml-auto mt-0 h-dvh max-h-dvh w-[min(100vw,26rem)] rounded-none rounded-l-2xl max-sm:mb-0 max-sm:mt-auto max-sm:h-auto max-sm:max-h-[88dvh] max-sm:w-full max-sm:rounded-b-none max-sm:rounded-t-2xl",
        className
      )}
    >
      <div className={cn("grid max-h-[inherit] gap-4 overflow-y-auto overscroll-contain p-5 pb-safe sm:p-6", tone === "danger" && "border-t-4 border-danger")}>
        {/* drag-handle affordance: phones only (sheets and dialogs both dock to the bottom there) */}
        <span aria-hidden className="mx-auto -mb-1 -mt-2 h-1 w-10 rounded-full bg-foreground/20 sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-1">
            <h2 id={`${uid}-t`} className="t-h3 flex items-center gap-2">
              {tone === "danger" && <TriangleAlert aria-hidden className="size-5 shrink-0 text-danger" />}
              {title}
            </h2>
            {description && <p id={`${uid}-d`} className="t-small text-ink-2">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-m-1.5 rounded-md p-1.5 text-ink-2 hover:bg-muted hover:text-foreground">
            <X aria-hidden className="size-4" />
          </button>
        </div>
        {children}
        {footer && <div className="flex flex-wrap justify-end gap-2 pt-1">{footer}</div>}
      </div>
    </dialog>
  )
}

export { Dialog }
