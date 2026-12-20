import * as React from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/**
 * Variants: primary (alias: default), secondary, outline, ghost, danger (alias: destructive = soft red),
 * lens (tinted by the nearest [data-lens]), link.
 * Sizes: xs, sm, default, lg, xl + icon sizes. Use `buttonVariants()` to style a <Link>.
 */
const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent bg-clip-padding font-semibold whitespace-nowrap transition-[background-color,box-shadow,transform,color,border-color] duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/45 focus-visible:ring-offset-0 active:not-aria-[haspopup]:translate-y-px active:not-aria-[haspopup]:shadow-none disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "edge-key bg-primary text-primary-foreground hover:bg-[color-mix(in_oklch,var(--primary),black_10%)] dark:hover:bg-[color-mix(in_oklch,var(--primary),white_10%)]",
        primary: "edge-key bg-primary text-primary-foreground hover:bg-[color-mix(in_oklch,var(--primary),black_10%)] dark:hover:bg-[color-mix(in_oklch,var(--primary),white_10%)]",
        outline:
          "border-input bg-card text-foreground shadow-xs hover:border-ring/60 hover:bg-raised aria-expanded:bg-muted",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_7%)] aria-expanded:bg-secondary",
        ghost:
          "text-foreground/85 hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        destructive:
          "bg-danger-soft text-destructive hover:bg-[color-mix(in_oklch,var(--danger-soft),var(--destructive)_14%)] focus-visible:border-destructive/40 focus-visible:ring-destructive/20",
        danger:
          "bg-destructive text-white shadow-xs hover:brightness-110 dark:text-[oklch(0.2_0.03_27)] focus-visible:ring-destructive/30",
        lens:
          "border-[hsl(var(--lens-h,220)_55%_32%/0.4)] bg-[hsl(var(--lens-h,220)_70%_94%)] text-[hsl(var(--lens-h,220)_55%_28%)] hover:bg-[hsl(var(--lens-h,220)_70%_90%)] dark:border-[hsl(var(--lens-h,220)_70%_80%/0.4)] dark:bg-[hsl(var(--lens-h,220)_40%_18%)] dark:text-[hsl(var(--lens-h,220)_70%_82%)] dark:hover:bg-[hsl(var(--lens-h,220)_40%_24%)]",
        link: "h-auto rounded-sm px-0 text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-3.5 text-sm",
        xs: "h-7 gap-1 rounded-md px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-8 gap-1.5 rounded-md px-3 text-[0.8125rem] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 px-5 text-[0.9375rem]",
        xl: "h-12 rounded-xl px-6 text-base [&_svg:not([class*='size-'])]:size-[1.1rem]",
        icon: "size-9",
        "icon-xs": "size-7 rounded-md [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8 rounded-md",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    /** Shows a spinner, sets aria-busy and blocks clicks. */
    loading?: boolean
    /** Icon slots (any node, usually a lucide icon). */
    leadingIcon?: React.ReactNode
    trailingIcon?: React.ReactNode
  }

function Spinner() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="animate-[spin_700ms_linear_infinite]">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

function Button({
  className,
  variant = "default",
  size = "default",
  loading = false,
  leadingIcon,
  trailingIcon,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {loading ? <Spinner /> : leadingIcon}
      {children}
      {!loading && trailingIcon}
    </ButtonPrimitive>
  )
}

/** Square icon-only button. `label` is required: it becomes the accessible name. */
function IconButton({
  label,
  variant = "ghost",
  size = "icon",
  children,
  ...props
}: Omit<ButtonProps, "leadingIcon" | "trailingIcon"> & { label: string }) {
  return (
    <Button variant={variant} size={size} aria-label={label} title={label} {...props}>
      {children}
    </Button>
  )
}

export { Button, IconButton, buttonVariants }
