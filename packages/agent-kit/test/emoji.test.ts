import { emotions, type Emotion, type Intents } from "@openpet/core"
import { expect, test } from "vitest"
import {
  contractPrompt,
  createIntentParser,
  createLifecyclePort,
  createReveal,
} from "../src/index.ts"

const feel = Object.keys(emotions) as Emotion[]
const pleased = { emotion: "pleased", level: "clearly" }

const idle = {
  send: () => {},
  showText: () => {},
  express: () => {},
  endText: () => {},
  interrupt: () => {},
}
const setups: Record<string, (intents: Intents) => unknown> = {
  contractPrompt,
  createIntentParser,
  createReveal: (intents) => createReveal(idle, intents),
  createLifecyclePort: (intents) => createLifecyclePort(idle, intents),
}

const malformed: readonly (readonly [string, unknown])[] = [
  ["another word than default", "all"],
  ["null", null],
  ["a number", 5],
  ["an empty list", []],
  ["a Map", new Map([["😄", pleased]])],
  ["an empty key", { "": pleased }],
  ["a word", { happy: pleased }],
  ["a digit", { "1": pleased }],
  ["a symbol that is no emoji", { "★": pleased }],
  ["two emoji", { "😄😄": pleased }],
  ["an emoji with a space", { "😄 ": pleased }],
  ["a variation selector Unicode doesn't list", { "🙂\ufe0f": pleased }],
  ["a skin tone on a face that takes none", { "🙂🏽": pleased }],
  ["a skin tone alone", { "🏽": pleased }],
  ["an open joiner", { "👩\u200d": pleased }],
  ["a joined keycap, which is two graphemes", { "1️⃣\u200d😄": pleased }],
  ["half a flag", { "🇫": pleased }],
  ["a flag of no region", { "🇽🇽": pleased }],
  ["no feel", { "😄": undefined }],
  ["an emotion alone", { "😄": { emotion: "pleased" } }],
  ["an unknown emotion", { "😄": { emotion: "joy", level: "clearly" } }],
  ["an unknown level", { "😄": { emotion: "pleased", level: "very" } }],
  ["an emotion in a list", { "😄": { ...pleased, emotion: ["pleased"] } }],
  ["a level in a list", { "😄": { ...pleased, level: ["clearly"] } }],
]

for (const [entry, setUp] of Object.entries(setups)) {
  const rows =
    entry === "createIntentParser"
      ? malformed
      : malformed.filter(([name]) => name === "a Map")
  test.each(rows)(`${entry} rejects a map with %s`, (_, emoji) => {
    for (const declared of [feel, undefined])
      expect(() => setUp({ feel: declared, emoji } as Intents)).toThrow(
        RangeError
      )
  })
}

test.each(["❤", "❤️", "👍🏽", "1️⃣", "🇫🇷", "👩🏽‍❤️‍👨🏻", "🏴󠁧󠁢󠁥󠁮󠁧󠁿"])(
  "%s is one emoji",
  (emoji) => {
    expect(
      contractPrompt({
        feel,
        emoji: { [emoji]: { emotion: "calm", level: "slightly" } },
      })
    ).toContain(`: ${emoji} calm slightly.`)
  }
)

test("the default map gives at most one clear feel per emotion", () => {
  const listed = /feel too: (.+?)\. One/.exec(
    contractPrompt({ feel, emoji: "default" })
  )![1]!
  const entries = listed.split(", ").map((entry) => entry.split(" "))
  expect(entries.length).toBeGreaterThan(0)
  expect(new Set(entries.map(([, emotion]) => emotion)).size).toBe(
    entries.length
  )
  expect(entries.every(([, , level]) => level === "clearly")).toBe(true)
})
