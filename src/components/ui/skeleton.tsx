import { cn } from "cn"

/** A placeholder block with a shimmer. Hidden from screen readers: label the loading region instead. */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn("skeleton-shine rounded-md bg-[var(--skeleton)]", className)}
      {...props}
    />
  )
}

export { Skeleton }
