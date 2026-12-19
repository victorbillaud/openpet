import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollToEnd,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area"
import { ArrowDown } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"

/** @experimental */
export function MessageScroller({ children }: { children: ReactNode }) {
  return (
    <ScrollArea stickToEnd className="min-h-0">
      <ScrollAreaViewport
        role="log"
        aria-label="Conversation"
        className="size-full overscroll-contain [scrollbar-width:thin]"
      >
        <ScrollAreaContent className="flex flex-col gap-9 px-1 py-2">
          {children}
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <ScrollAreaScrollToEnd
        aria-label="Jump to latest message"
        className="absolute bottom-1 left-1/2 hidden size-9 -translate-x-1/2 cursor-pointer place-items-center rounded-full border border-border bg-card shadow-sm hover:bg-muted data-visible:grid"
      >
        <ArrowDown className="size-4" />
      </ScrollAreaScrollToEnd>
    </ScrollArea>
  )
}

/** @experimental */
export function Message({
  align = "start",
  ...props
}: ComponentProps<"div"> & { align?: "start" | "end" }) {
  return (
    <div
      role="group"
      data-slot="message"
      data-align={align}
      className="flex min-w-0 flex-col gap-3 leading-relaxed wrap-anywhere data-[align=end]:items-end"
      {...props}
    />
  )
}

/** @experimental */
export function Bubble({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="bubble"
      className="max-w-[85%] rounded-2xl bg-muted px-4 py-2.5 whitespace-pre-wrap"
    >
      {children}
    </div>
  )
}
