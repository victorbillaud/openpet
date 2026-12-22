import type { FeelIntent } from "@openpet/core"
import { createGraphemes } from "./graphemes.ts"
import { createCodeTracker } from "./markdown.ts"
import type { AnchoredIntent, DroppedIntent, ParsedText } from "./parser.ts"

/** @experimental Whether the text shows its mapped emoji or loses them. */
export type EmojiDisplay = "keep" | "strip"

/**
 * Reads the active emoji out of text whose tags are already gone. Each call
 * takes the next part and moves its anchors to the text finally shown.
 */
export function createEmojiReader(
  active: ReadonlyMap<string, FeelIntent>,
  display: EmojiDisplay
): (part: ParsedText, final: boolean) => ParsedText {
  const emoji = [...active.keys()]
  const startsGrapheme = createGraphemes()
  const markdown = createCodeTracker()
  // Offsets into the text before any emoji is stripped.
  let at = 0
  let stripped = 0
  let tags: (AnchoredIntent | DroppedIntent)[] = []
  let halfCharacter = ""
  /** The grapheme so far, while it could still become an active emoji. */
  let held = ""
  let holding = true
  let run: string | undefined
  let afterSpace = false
  let skipsSpace = false

  return (part, final) => {
    let text = ""
    const intents: AnchoredIntent[] = []
    const dropped: DroppedIntent[] = []
    tags.push(
      ...[...part.intents, ...part.dropped].sort((a, b) => a.offset - b.offset)
    )

    const passTags = (end: number, shownAt = Infinity) => {
      const passed = tags.filter((tag) => tag.offset <= end)
      if (!passed.length) return
      tags = tags.slice(passed.length)
      run = undefined
      for (const tag of passed) {
        const offset = Math.min(tag.offset, shownAt) - stripped
        if ("intent" in tag) intents.push({ ...tag, offset })
        else dropped.push({ ...tag, offset })
      }
    }
    const show = (characters: string) => {
      markdown.add(characters)
      run = undefined
      if (skipsSpace && characters === " ") stripped++
      else {
        text += characters
        afterSpace = characters === " "
      }
      skipsSpace = false
    }
    const endGrapheme = () => {
      const grapheme = held
      held = ""
      const intent = active.get(grapheme)
      if (!intent || markdown.inCode()) return show(grapheme)
      const start = at - grapheme.length
      if (display === "strip") {
        passTags(at - 1, start)
        stripped += grapheme.length
        skipsSpace = afterSpace
      } else {
        passTags(at - 1)
        text += grapheme
        afterSpace = false
      }
      markdown.add(grapheme)
      if (run !== grapheme) intents.push({ offset: at - stripped, intent })
      run = grapheme
    }

    let input = halfCharacter + part.text
    halfCharacter = final ? "" : (/[\ud800-\udbff]$/.exec(input)?.[0] ?? "")
    input = input.slice(0, input.length - halfCharacter.length)
    for (const character of input) {
      if (startsGrapheme(character.codePointAt(0)!)) {
        if (held) endGrapheme()
        passTags(at)
        holding = true
      }
      at += character.length
      held += character
      holding &&= emoji.some((written) => written.startsWith(held))
      if (!holding) {
        show(held)
        held = ""
      }
    }
    if (final && held) endGrapheme()
    if (!held) passTags(at)
    return { text, intents, dropped }
  }
}
