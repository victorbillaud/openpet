import { ChevronRight } from "lucide-react"
import { Collapsible } from "radix-ui"
import type { ReactNode } from "react"

/** @experimental */
export function TraceLine({
  status,
  children,
}: {
  status?: string
  children: ReactNode
}) {
  return (
    <span
      data-slot="trace-line"
      data-status={status}
      className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground in-[a:hover,button:hover]:text-foreground data-[status=failed]:text-destructive [&>svg]:size-4 [&>svg]:shrink-0 data-[status=succeeded]:[&>svg]:text-success motion-safe:data-[status=running]:[&>svg]:animate-spin"
    >
      {children}
    </span>
  )
}

/** @experimental */
export function TraceCollapsible({
  title,
  children,
}: {
  title: ReactNode
  children: ReactNode
}) {
  return (
    <Collapsible.Root data-slot="trace-collapsible">
      <Collapsible.Trigger className="group flex max-w-full cursor-pointer items-center gap-1 py-1 text-left text-muted-foreground hover:text-foreground">
        {title}
        <ChevronRight className="size-4 shrink-0 group-aria-expanded:rotate-90 motion-safe:transition-transform" />
      </Collapsible.Trigger>
      <Collapsible.Content className="mt-2 ml-2 flex min-w-0 flex-col gap-2 border-l border-border pl-4">
        {children}
      </Collapsible.Content>
    </Collapsible.Root>
  )
}
