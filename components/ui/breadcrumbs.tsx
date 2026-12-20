import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { cn } from "cn"

export type Crumb = { label: string; href?: string }

function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={cn("text-sm", className)}>
      <ol className="flex flex-wrap items-center gap-1 text-ink-3">
        {items.map((c, i) => {
          const last = i === items.length - 1
          return (
            <li key={`${c.label}-${i}`} className="inline-flex items-center gap-1">
              {c.href && !last ? (
                <Link href={c.href} className="rounded-sm hover:text-foreground hover:underline underline-offset-4">{c.label}</Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={last ? "text-foreground/90" : undefined}>{c.label}</span>
              )}
              {!last && <ChevronRight aria-hidden className="size-3.5" />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export { Breadcrumbs }
