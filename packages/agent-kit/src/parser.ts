import type { Intent, Intents } from "@openpet/core"
import { createEmojiReader, type EmojiDisplay } from "./emoji-reader.ts"
import { activeEmoji } from "./emoji.ts"
import { isLevel } from "./vocabulary.ts"

/** @experimental Reads intent tags and the creature's emoji out of the mind's streamed text. */
export interface IntentParser {
  push(chunk: string): ParsedText
  /** The stream ended: normally, with an error or cut off by the user. All three are handled alike. */
  end(): ParsedText
}

/**
 * @experimental What one call releases. Every call's `text`, concatenated, is
 * the stream's whole stripped text.
 */
export interface ParsedText {
  readonly text: string
  readonly intents: readonly AnchoredIntent[]
  readonly dropped: readonly DroppedIntent[]
}

/**
 * @experimental An intent at its place in the stripped text, counted in UTF-16
 * code units from the start of the stream.
 */
export interface AnchoredIntent {
  readonly offset: number
  readonly intent: Intent
}

/** @experimental A tag that gave no intent, at its place in the stripped text. */
export interface DroppedIntent {
  readonly offset: number
  /** As written. */
  readonly tag: string
  readonly reason: "undeclared" | "unknown level" | "malformed" | "unclosed"
}

type Reading = Intent | DroppedIntent["reason"]

interface Tag {
  readonly name: string
  readonly read: (body: string, intents?: Intents) => Reading
}

const tags: readonly Tag[] = [
  { name: "feel", read: readFeel },
  { name: "/feel", read: () => "malformed" },
  { name: "look", read: readLook },
  { name: "/look", read: () => "malformed" },
  { name: "do", read: readDo },
  { name: "/do", read: () => "malformed" },
]

const nameWindow = Math.max(...tags.map((tag) => tag.name.length)) + 1
const afterName = /[\s/>]/
// Bounds how long text can be held back waiting for a `>`. Provisional: no
// source. The longest valid tag, `<feel concerned strongly/>`, is 26.
const maxTagLength = 64

/** @experimental Throws `RangeError` on a malformed `intents.emoji`. */
export function createIntentParser(
  intents?: Intents,
  { emojiDisplay = "keep" }: { readonly emojiDisplay?: EmojiDisplay } = {}
): IntentParser {
  const emoji = activeEmoji(intents)
  const readEmoji = emoji.size
    ? createEmojiReader(emoji, emojiDisplay)
    : undefined
  let held = ""
  let released = 0
  let ended = false
  const read = (chunk: string, final: boolean): ParsedText => {
    const { rest, ...parsed } = scan(held + chunk, final, released, intents)
    held = rest
    released += parsed.text.length
    return readEmoji ? readEmoji(parsed, final) : parsed
  }
  return {
    push(chunk) {
      if (ended) return { text: "", intents: [], dropped: [] }
      return read(chunk, false)
    },
    end() {
      ended = true
      return read("", true)
    },
  }
}

function scan(
  input: string,
  final: boolean,
  start: number,
  intents?: Intents
): ParsedText & { readonly rest: string } {
  let text = ""
  const found: AnchoredIntent[] = []
  const dropped: DroppedIntent[] = []
  const parsedUpTo = (from: number) => ({
    text,
    intents: found,
    dropped,
    rest: input.slice(from),
  })
  let at = 0
  while (at < input.length) {
    const lt = input.indexOf("<", at)
    if (lt === -1) {
      text += input.slice(at)
      break
    }
    text += input.slice(at, lt)
    const tag = opening(input, lt, final)
    if (tag === "hold") return parsedUpTo(lt)
    if (tag === undefined) {
      text += "<"
      at = lt + 1
      continue
    }
    const offset = start + text.length
    const window = input.slice(lt, lt + maxTagLength)
    const end = window.search(/[>\n]/)
    if (end === -1 && window.length < maxTagLength && !final)
      return parsedUpTo(lt)
    if (window[end] === ">") {
      const written = window.slice(0, end + 1)
      const reading = tag.read(
        input.slice(lt + 1 + tag.name.length, lt + end),
        intents
      )
      if (typeof reading === "string")
        dropped.push({ offset, tag: written, reason: reading })
      else found.push({ offset, intent: reading })
      at = lt + written.length
    } else {
      const written = end === -1 ? window : window.slice(0, end)
      dropped.push({ offset, tag: written, reason: "unclosed" })
      at = lt + written.length
    }
  }
  return parsedUpTo(input.length)
}

function opening(
  input: string,
  lt: number,
  final: boolean
): Tag | "hold" | undefined {
  const after = input.slice(lt + 1, lt + 1 + nameWindow)
  const tag = tags.find(
    ({ name }) =>
      after.startsWith(name) &&
      (after.length === name.length
        ? final
        : afterName.test(after[name.length] ?? ""))
  )
  if (tag) return tag
  if (!final && tags.some(({ name }) => name.startsWith(after))) return "hold"
  return undefined
}

const wordsOf = (body: string) =>
  body
    .replace(/\/$/, "")
    .split(/\s+/)
    .filter((word) => word !== "")

function readFeel(body: string, intents?: Intents): Reading {
  const words = wordsOf(body)
  if (words.length !== 2 || body.includes("=")) return "malformed"
  const [word, level = ""] = words
  const emotion = intents?.feel?.find((declared) => declared === word)
  if (emotion === undefined) return "undeclared"
  if (!isLevel(level)) return "unknown level"
  return { verb: "feel", emotion, level }
}

function oneWord(body: string): string | undefined {
  const words = wordsOf(body)
  return words.length === 1 && !body.includes("=") ? words[0] : undefined
}

function readLook(body: string, intents?: Intents): Reading {
  const word = oneWord(body)
  if (word === undefined) return "malformed"
  const target = intents?.look?.find((declared) => declared === word)
  if (target === undefined) return "undeclared"
  return { verb: "look", target }
}

function readDo(body: string, intents?: Intents): Reading {
  const word = oneWord(body)
  if (word === undefined) return "malformed"
  const clip = intents?.do?.find((declared) => declared === word)
  if (clip === undefined) return "undeclared"
  return { verb: "do", clip }
}
