import type { ComponentProps } from "react"
import { cn } from "../../lib/utils.ts"

type ButtonProps = ComponentProps<"button"> & {
  variant?: "default" | "outline"
  size?: "default" | "icon"
}

/** @experimental */
export function Button({ variant, size, className, ...props }: ButtonProps) {
  return (
    <button
      data-slot="button"
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        variant === "outline"
          ? "border border-border bg-card hover:bg-muted [&_svg]:text-muted-foreground"
          : "bg-primary text-primary-foreground hover:bg-primary/85",
        size === "icon" ? "size-10 [&_svg]:size-5" : "min-h-10 px-4 py-2",
        className
      )}
      {...props}
    />
  )
}
