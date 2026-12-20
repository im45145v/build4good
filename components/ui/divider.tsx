import { cn } from "cn"

/** Rule with an optional centred label. Dashed by default (workbench stitching). */
function Divider({ label, solid = false, className }: { label?: string; solid?: boolean; className?: string }) {
  const line = cn("flex-1 border-t", solid ? "border-border" : "border-dashed border-input")
  if (!label) return <hr className={cn("border-0 border-t", solid ? "border-border" : "border-dashed border-input", className)} />
  return (
    <div role="separator" aria-label={label} className={cn("flex items-center gap-3 text-xs font-medium text-ink-3", className)}>
      <span className={line} />
      {label}
      <span className={line} />
    </div>
  )
}

export { Divider }
