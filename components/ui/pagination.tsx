import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "cn"

function pages(page: number, total: number): (number | "gap")[] {
  const set = new Set([1, total, page, page - 1, page + 1])
  const list = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b)
  const out: (number | "gap")[] = []
  list.forEach((n, i) => {
    if (i && n - list[i - 1] > 1) out.push("gap")
    out.push(n)
  })
  return out
}

/** Link-based pagination (works in server components). `hrefFor(page)` builds each URL. */
function Pagination({
  page,
  totalPages,
  hasMore,
  hrefFor,
  className,
}: {
  page: number
  /** Known page count: renders numbered pages. */
  totalPages?: number
  /** Unknown total: pass `hasMore` instead and only Previous / Next (with the current page) render. */
  hasMore?: boolean
  hrefFor: (page: number) => string
  className?: string
}) {
  const item = "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-2 text-sm font-medium t-num transition-colors"
  if (totalPages === undefined) {
    if (page <= 1 && !hasMore) return null
    const btn = "inline-flex h-9 items-center gap-1 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-muted"
    const off = "inline-flex h-9 items-center gap-1 rounded-md border border-transparent px-3 text-sm font-medium text-ink-3 opacity-40"
    return (
      <nav aria-label="Pagination" className={cn("flex items-center justify-center gap-3", className)}>
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} rel="prev" className={btn}><ChevronLeft aria-hidden className="size-4" />Previous</Link>
        ) : (
          <span aria-hidden className={off}><ChevronLeft className="size-4" />Previous</span>
        )}
        <span aria-current="page" className="t-caption t-num">Page {page}</span>
        {hasMore ? (
          <Link href={hrefFor(page + 1)} rel="next" className={btn}>Next<ChevronRight aria-hidden className="size-4" /></Link>
        ) : (
          <span aria-hidden className={off}>Next<ChevronRight className="size-4" /></span>
        )}
      </nav>
    )
  }
  if (totalPages <= 1) return null
  return (
    <nav aria-label="Pagination" className={cn("flex items-center justify-center gap-1.5", className)}>
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} rel="prev" aria-label="Previous page" className={cn(item, "border-input bg-card hover:bg-muted")}><ChevronLeft aria-hidden className="size-4" /></Link>
      ) : (
        <span aria-hidden className={cn(item, "border-transparent text-ink-3 opacity-40")}><ChevronLeft className="size-4" /></span>
      )}
      {pages(page, totalPages).map((p, i) =>
        p === "gap" ? (
          <span key={`g${i}`} aria-hidden className="px-1 text-ink-3">…</span>
        ) : (
          <Link
            key={p}
            href={hrefFor(p)}
            aria-current={p === page ? "page" : undefined}
            aria-label={`Page ${p}`}
            className={cn(item, p === page ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted")}
          >
            {p}
          </Link>
        )
      )}
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} rel="next" aria-label="Next page" className={cn(item, "border-input bg-card hover:bg-muted")}><ChevronRight aria-hidden className="size-4" /></Link>
      ) : (
        <span aria-hidden className={cn(item, "border-transparent text-ink-3 opacity-40")}><ChevronRight className="size-4" /></span>
      )}
    </nav>
  )
}

export { Pagination }
