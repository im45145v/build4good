import { cn } from "cn"

/** Typography for rendered markdown-lite / user content: wrap the output in <Prose>. */
function Prose({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("prose-b4g", className)} {...props} />
}

export { Prose }
