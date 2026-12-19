import type { ReactNode } from "react"

/** @experimental */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <section
      data-slot="empty"
      className="flex min-h-0 flex-col items-start justify-center-safe gap-[clamp(0.625rem,2dvh,1rem)] overflow-auto p-1 sm:[&>button]:mt-2"
    >
      {children}
    </section>
  )
}
