import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaScrollToEnd,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area"
import { lineOf, type StreamEntry } from "./play.ts"

export function Stream({
  live,
  stream,
}: {
  readonly live: boolean
  readonly stream: readonly StreamEntry[]
}) {
  return (
    <section className="stream">
      <h2>Stream</h2>
      <ScrollArea stickToEnd>
        <ScrollAreaViewport role="log" aria-label="Stream">
          <ScrollAreaContent>
            {live ? (
              <p>Live: the creature has no inputs.</p>
            ) : (
              stream.map((entry, i) => (
                <p key={i} data-kind={entry.kind}>
                  {lineOf(entry)}
                </p>
              ))
            )}
          </ScrollAreaContent>
        </ScrollAreaViewport>
        <ScrollAreaScrollbar orientation="vertical">
          <ScrollAreaThumb />
        </ScrollAreaScrollbar>
        <ScrollAreaScrollToEnd aria-label="Follow the stream">
          ↓
        </ScrollAreaScrollToEnd>
      </ScrollArea>
    </section>
  )
}
