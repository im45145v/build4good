import { cn } from "cn"

function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-input border-b-2 bg-card px-1 font-mono text-[0.7rem] font-medium text-ink-2", className)}
      {...props}
    />
  )
}

export { Kbd }
