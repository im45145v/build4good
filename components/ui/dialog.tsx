"use client"

import * as React from "react"
import { X } from "lucide-react"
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
  className,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children?: React.ReactNode
  footer?: React.ReactNode
  variant?: "dialog" | "sheet"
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
        "m-auto w-[min(92vw,34rem)] rounded-2xl border border-border bg-popover p-0 text-popover-foreground shadow-xl backdrop:bg-[oklch(0.2_0.03_60/0.5)] backdrop:backdrop-blur-[2px]",
        variant === "sheet" && "mr-0 ml-auto mt-0 h-dvh max-h-dvh w-[min(100vw,26rem)] rounded-none rounded-l-2xl max-sm:mb-0 max-sm:mt-auto max-sm:h-auto max-sm:max-h-[85dvh] max-sm:w-full max-sm:rounded-b-none max-sm:rounded-t-2xl",
        className
      )}
    >
      <div className="grid max-h-[inherit] gap-4 overflow-y-auto p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-1">
            <h2 id={`${uid}-t`} className="t-h3">{title}</h2>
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
