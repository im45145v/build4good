import * as React from "react"
import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react"
import { cn } from "cn"

type Kind = "info" | "success" | "warning" | "danger"
const KIND: Record<Kind, { box: string; Icon: typeof Info; role: "status" | "alert" }> = {
  info: { box: "border-primary/25 bg-primary-soft text-primary-soft-foreground", Icon: Info, role: "status" },
  success: { box: "border-success/30 bg-success-soft text-success", Icon: CheckCircle2, role: "status" },
  warning: { box: "border-warning/35 bg-warning-soft text-warning", Icon: AlertTriangle, role: "status" },
  danger: { box: "border-destructive/30 bg-danger-soft text-destructive", Icon: OctagonAlert, role: "alert" },
}

/** Inline alert (no toasts). Title is the what; children explain how to fix it. */
function Alert({
  kind = "info",
  title,
  children,
  action,
  className,
}: {
  kind?: Kind
  title?: React.ReactNode
  children?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  const { box, Icon, role } = KIND[kind]
  return (
    <div role={role} className={cn("flex gap-3 rounded-lg border px-4 py-3 text-sm", box, className)}>
      <Icon aria-hidden className="mt-0.5 size-[1.1rem] shrink-0" />
      <div className="grid flex-1 gap-0.5">
        {title && <p className="font-semibold leading-snug">{title}</p>}
        {children && <div className="leading-relaxed text-foreground/85">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  )
}

export { Alert }
