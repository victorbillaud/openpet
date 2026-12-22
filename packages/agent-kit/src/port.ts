import type { Intents, LifecycleEvent, Runtime } from "@openpet/core"
import type { EmojiDisplay } from "./emoji-reader.ts"
import { activeEmoji } from "./emoji.ts"
import type { ParsedText } from "./parser.ts"
import { createReveal, type Reveal } from "./reveal.ts"

/** @experimental */
export type CloseReason = "error" | "abort" | "disconnect"

/** @experimental The bridge reports only the root assistant's text. */
export interface LifecyclePort {
  send(event: LifecycleEvent): void
  startText(messageId: string): void
  pushText(messageId: string, delta: string): void
  endText(messageId: string): void
  close(reason: CloseReason): void
}

/** @experimental Close in the bridge's finally block, even between runs. */
export function createLifecyclePort(
  runtime: Pick<
    Runtime,
    "send" | "showText" | "endText" | "express" | "interrupt"
  >,
  intents?: Intents,
  onText?: (messageId: string, part: ParsedText) => void,
  { emojiDisplay }: { readonly emojiDisplay?: EmojiDisplay } = {}
): LifecyclePort {
  // Each message builds its own parser, so a malformed map would throw there.
  activeEmoji(intents)
  const turns = new Map<string | undefined, string>()
  let text: { id: string; reveal: Reveal } | undefined

  const finish = () => {
    if (!text) return
    const { id, reveal } = text
    text = undefined
    const part = reveal.end()
    onText?.(id, part)
  }

  return {
    send(event) {
      runtime.send(event)
      if (event.type === "session.start") {
        turns.clear()
        text = undefined
        return
      }
      const { type, agent, id } = event
      if (type === "turn.started") {
        if (turns.get(agent) === id) return
        turns.delete(agent)
        turns.set(agent, id)
      } else if (type.startsWith("turn.") && turns.get(agent) === id) {
        turns.delete(agent)
      }
    },
    startText(id) {
      if (text?.id === id) return
      finish()
      text = { id, reveal: createReveal(runtime, intents, { emojiDisplay }) }
    },
    pushText(id, delta) {
      if (text?.id !== id) return
      const part = text.reveal.push(delta)
      onText?.(id, part)
    },
    endText(id) {
      if (text?.id === id) finish()
    },
    close(reason) {
      try {
        if (reason !== "abort") finish()
        else if (text) {
          text.reveal.cut()
          text = undefined
        } else if (turns.size) runtime.interrupt()
      } finally {
        const type = reason === "error" ? "turn.failed" : "turn.cancelled"
        for (const [agent, id] of turns) {
          runtime.send(agent === undefined ? { type, id } : { type, id, agent })
        }
        turns.clear()
      }
    },
  }
}
