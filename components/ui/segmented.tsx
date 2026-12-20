import * as React from "react"
import { cn } from "cn"

export type SegmentedOption = { value: string; label: string; icon?: React.ReactNode; count?: number }

/**
 * Segmented control built on native radios: works in plain <form method="get"> filters, no JS needed.
 * Uncontrolled: name + defaultValue. Controlled (client parent): value + onChange.
 */
function Segmented({
  name,
  options,
  defaultValue,
  value,
  onChange,
  label,
  size = "md",
  className,
}: {
  name: string
  options: SegmentedOption[]
  defaultValue?: string
  value?: string
  onChange?: (value: string) => void
  label: string
  size?: "sm" | "md"
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-lg border border-border bg-sunken p-0.5", className)}>
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            "relative inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md font-medium text-ink-2 transition-colors hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-checked:ring-1 has-checked:ring-border has-focus-visible:ring-3 has-focus-visible:ring-ring/45 [&_svg]:size-4",
            size === "sm" ? "px-2.5 py-1 text-[0.8125rem]" : "px-3.5 py-1.5 text-sm"
          )}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            className="sr-only"
            {...(value !== undefined ? { checked: value === o.value, onChange: () => onChange?.(o.value) } : { defaultChecked: defaultValue === o.value, onChange: onChange ? () => onChange(o.value) : undefined })}
          />
          {o.icon}
          {o.label}
          {o.count != null && <span className="t-num text-xs text-ink-3">{o.count}</span>}
        </label>
      ))}
    </div>
  )
}

export { Segmented }
