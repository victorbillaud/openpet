import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollToEnd,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area"
import { ArrowDown, LoaderCircle } from "lucide-react"
import { labelText, type Turn } from "../chat/conversation.ts"
import { Sources, Tool } from "./tools.tsx"

/** @experimental */
export function Chat({ turns }: { turns: readonly Turn[] }) {
  return (
    <ScrollArea stickToEnd className="min-h-0">
      <ScrollAreaViewport
        role="log"
        aria-label="Conversation"
        className="size-full overscroll-contain [scrollbar-width:thin]"
      >
        <ScrollAreaContent className="flex flex-col gap-9 px-1 py-2">
          {turns.map((turn) => (
            <Message key={turn.id} turn={turn} />
          ))}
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

function Message({ turn }: { turn: Turn }) {
  const running = turn.status === "running"
  return (
    <article className="flex min-w-0 flex-col gap-5 leading-relaxed wrap-anywhere">
      <div
        role="group"
        aria-label="You"
        className="max-w-[85%] self-end rounded-2xl bg-muted px-4 py-2.5 whitespace-pre-wrap"
      >
        {labelText(turn.question)}
      </div>
      <div
        role="group"
        aria-label="Assistant"
        aria-busy={running}
        className="flex min-w-0 flex-col gap-3"
      >
        {turn.parts.map((part, index) =>
          part.type === "text" ? (
            <p key={index} className="whitespace-pre-wrap">
              {part.text}
            </p>
          ) : (
            <Tool key={part.id} call={part} />
          )
        )}
        {running && turn.parts.length === 0 && (
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 motion-safe:animate-spin" />
            Working…
          </span>
        )}
        {turn.status === "stopped" && (
          <span className="text-sm text-muted-foreground">Stopped</span>
        )}
        {turn.status === "failed" && (
          <p role="alert" className="text-sm text-destructive">
            {turn.error ?? "The research request failed. Please try again."}
          </p>
        )}
        {turn.sources.length > 0 && <Sources sources={turn.sources} />}
      </div>
    </article>
  )
}
