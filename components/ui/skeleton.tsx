import { cn } from "cn"

/** Shimmering placeholder. Size it with className (h-4 w-32, size-10 rounded-full...). */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div aria-hidden="true" data-slot="skeleton" className={cn("skeleton h-4 w-full", className)} {...props} />
}

/** Ready-made card skeleton for list/grid loading states. */
function CardSkeleton({ className }: { className?: string }) {
  return (
    <div role="status" aria-label="Loading" className={cn("grid gap-3 rounded-xl border border-border bg-card p-4", className)}>
      <div className="flex items-center gap-3"><Skeleton className="size-9 rounded-full" /><Skeleton className="h-3 w-28" /></div>
      <Skeleton className="h-5 w-4/5" />
      <Skeleton className="w-full" />
      <Skeleton className="w-2/3" />
    </div>
  )
}

export { Skeleton, CardSkeleton }
