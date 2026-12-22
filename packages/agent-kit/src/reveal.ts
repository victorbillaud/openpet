import type { Intents, Runtime } from "@openpet/core"
import type { EmojiDisplay } from "./emoji-reader.ts"
import {
  createIntentParser,
  type AnchoredIntent,
  type ParsedText,
} from "./parser.ts"

/** @experimental One message, measured in UTF-16 code units of the text finally shown. */
export interface Reveal {
  readonly shown: number
  push(chunk: string): ParsedText
  end(): ParsedText
  /** In manual mode, call even at zero to release leading intents. */
  showTo(total: number): void
  cut(): void
}

/** @experimental Arrival counts as display unless the host advances the text manually. */
export function createReveal(
  runtime: Pick<Runtime, "express" | "showText" | "endText" | "interrupt">,
  intents?: Intents,
  {
    manual = false,
    emojiDisplay,
  }: {
    readonly manual?: boolean
    readonly emojiDisplay?: EmojiDisplay
  } = {}
): Reveal {
  const parser = createIntentParser(intents, { emojiDisplay })
  let pending: AnchoredIntent[] = []
  let arrived = 0
  let shown: number | undefined
  let sealed = false
  let finished = false

  const showTo = (total: number) => {
    if (finished) return
    if (!Number.isSafeInteger(total) || total < 0 || total > arrived) {
      throw new RangeError(
        "Display a whole number of the available code units."
      )
    }
    const before = shown ?? 0
    if (total < before) return
    shown = total
    if (total > before) runtime.showText(total - before)
    if (sealed && total === arrived) {
      runtime.endText()
      finished = true
    }
    let reached = 0
    for (const { offset, intent } of pending) {
      if (offset > total) break
      runtime.express(intent)
      reached++
    }
    if (reached) pending = pending.slice(reached)
  }

  const release = (part: ParsedText) => {
    arrived += part.text.length
    for (const intent of part.intents) pending.push(intent)
    if (!manual) showTo(arrived)
    else if (shown !== undefined) showTo(shown)
    return part
  }

  return {
    get shown() {
      return shown ?? 0
    },
    push(chunk) {
      if (finished) throw new Error("The stream already ended.")
      return release(parser.push(chunk))
    },
    end() {
      sealed = true
      return release(parser.end())
    },
    showTo,
    cut() {
      parser.end()
      finished = true
      pending = []
      runtime.interrupt()
    },
  }
}
