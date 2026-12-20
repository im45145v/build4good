import * as React from "react"
import { cn } from "cn"
import { Breadcrumbs, type Crumb } from "./breadcrumbs"

/** Page title block: optional breadcrumbs, eyebrow, serif title, lead, actions on the right. */
function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  breadcrumbs,
  meta,
  size = "h1",
  className,
}: {
  eyebrow?: React.ReactNode
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  breadcrumbs?: Crumb[]
  /** Small row under the description: status pill, lens ring, avatars... */
  meta?: React.ReactNode
  size?: "display" | "h1" | "h2"
  className?: string
}) {
  const Title = size === "h2" ? "h2" : "h1"
  return (
    <header className={cn("mb-8 grid gap-4 border-b border-dashed border-input pb-6 sm:mb-10", className)}>
      {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="grid min-w-0 flex-1 basis-[28rem] gap-3">
          {eyebrow && <div className="t-eyebrow"><span aria-hidden className="size-1.5 rounded-full bg-marker ring-1 ring-marker-foreground/20" />{eyebrow}</div>}
          <Title className={size === "display" ? "t-display" : size === "h2" ? "t-h2" : "t-h1"}>{title}</Title>
          {description && <p className="t-lead">{description}</p>}
          {meta && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-2">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}

/** Section heading with optional description and right-aligned action (link or button). */
function Section({
  title,
  description,
  action,
  id,
  level = 2,
  className,
  children,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  id?: string
  level?: 2 | 3
  className?: string
  children?: React.ReactNode
}) {
  const H = level === 2 ? "h2" : "h3"
  return (
    <section aria-labelledby={id ? `${id}-h` : undefined} id={id} className={cn("grid gap-4", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div className="grid gap-1">
          <H id={id ? `${id}-h` : undefined} className={level === 2 ? "t-h2" : "t-h3"}>{title}</H>
          {description && <p className="t-small max-w-[62ch] text-ink-2">{description}</p>}
        </div>
        {action && <div className="text-sm font-semibold">{action}</div>}
      </div>
      {children}
    </section>
  )
}

export { PageHeader, Section }
