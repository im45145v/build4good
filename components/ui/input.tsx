import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { ChevronDown } from "lucide-react"
import { cn } from "cn"

const field =
  "w-full min-w-0 rounded-md border border-input bg-card px-3 text-base text-foreground shadow-[inset_0_1px_2px_oklch(0.3_0.04_60/0.06)] transition-[border-color,box-shadow] outline-none placeholder:text-ink-3 hover:border-ring/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-sunken disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(field, "h-10 py-1 file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground", className)}
      {...props}
    />
  )
}

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn(field, "min-h-24 py-2.5 leading-relaxed", className)} {...props} />
}

function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select data-slot="select" className={cn(field, "h-10 appearance-none py-1 pr-9", className)} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
    </div>
  )
}

function Checkbox({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <input
      type="checkbox"
      data-slot="checkbox"
      className={cn(
        "size-[1.15rem] shrink-0 cursor-pointer appearance-none rounded-[5px] border border-input bg-card bg-center bg-no-repeat transition-colors outline-none hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 checked:border-primary checked:bg-primary checked:bg-[url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='white' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'><path d='M3.5 8.5l3 3 6-7'/></svg>\")] dark:checked:bg-[url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23111' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'><path d='M3.5 8.5l3 3 6-7'/></svg>\")] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function Switch({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <input
      type="checkbox"
      role="switch"
      data-slot="switch"
      className={cn(
        "relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full border border-input bg-sunken transition-colors outline-none before:absolute before:left-0.5 before:top-1/2 before:size-[1.1rem] before:-translate-y-1/2 before:rounded-full before:bg-card before:shadow-sm before:ring-1 before:ring-foreground/15 before:transition-transform before:duration-200 checked:border-primary checked:bg-primary checked:before:translate-x-4 checked:before:bg-primary-foreground focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

/** Label + control + hint/error. Pass the control as children and give it the same id as htmlFor. */
function Field({
  label,
  htmlFor,
  id,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: string
  htmlFor: string
  /** Optional id for the wrapper (anchor / aria-labelledby). */
  id?: string
  hint?: React.ReactNode
  error?: React.ReactNode
  required?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <div id={id} className={cn("grid gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-semibold text-foreground">
        {label}
        {required && <span aria-hidden className="ml-0.5 text-destructive">*</span>}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-[0.8125rem] text-ink-3">{hint}</p>
      ) : null}
    </div>
  )
}

export { Input, Textarea, Select, Checkbox, Switch, Field }
