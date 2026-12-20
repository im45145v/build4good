import * as React from "react"
import { cn } from "cn"

const SIZE = {
  reading: "container-reading",
  content: "container-content",
  wide: "container-wide",
} as const

/** Width containers: reading 68ch, content 1120px, wide 1280px. Centres and pads responsively. */
function Container({
  size = "content",
  as: Tag = "div",
  className,
  ...props
}: React.ComponentProps<"div"> & { size?: keyof typeof SIZE; as?: React.ElementType }) {
  return <Tag className={cn(SIZE[size], className)} {...props} />
}

/** Vertical page rhythm wrapper: <PageShell><Container>...</Container></PageShell>. */
function PageShell({ className, ...props }: React.ComponentProps<"main">) {
  return <main className={cn("page-shell", className)} {...props} />
}

/** Main column + sticky 20rem rail from lg. Put page content in `children`, side panels in `rail`. */
function RailLayout({ rail, children, className }: { rail: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("layout-rail", className)}>
      <div className="min-w-0">{children}</div>
      <aside className="rail-sticky grid min-w-0 gap-4">{rail}</aside>
    </div>
  )
}

/** Auto-fill card grid (min 19rem). Add `stagger` for the load-in sequence. */
function CardGrid({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("grid-cards", className)} {...props} />
}

export { Container, PageShell, RailLayout, CardGrid }
