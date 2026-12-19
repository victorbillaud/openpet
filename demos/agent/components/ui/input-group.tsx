import type { ComponentProps, ReactNode } from "react"

/** @experimental */
export function InputGroup({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="input-group"
      role="group"
      className="flex min-w-0 flex-col gap-2 rounded-3xl border border-border bg-card p-3 shadow-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/15"
    >
      {children}
    </div>
  )
}

/** @experimental */
export function InputGroupTextarea(props: ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="input-group-control"
      rows={2}
      className="field-sizing-content max-h-[20dvh] min-h-10 resize-none bg-transparent px-2 py-1 text-base outline-none placeholder:text-muted-foreground"
      {...props}
    />
  )
}

/** @experimental */
export function InputGroupAddon({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="input-group-addon"
      className="flex items-center gap-1.5 pl-2 text-sm text-muted-foreground [&>svg]:size-4"
    >
      {children}
    </div>
  )
}
