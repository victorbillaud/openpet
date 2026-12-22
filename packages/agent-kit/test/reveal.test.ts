import { createRuntime, type Intent } from "@openpet/core"
import { expect, test } from "vitest"
import { createReveal } from "../src/index.ts"

const intents = { look: ["user"], feel: ["curious"] } as const
const look = { verb: "look", target: "user" }
const feel = { verb: "feel", emotion: "curious", level: "clearly" }

function display() {
  const calls: (number | string | Intent)[] = []
  const runtime = {
    showText: (units: number) => calls.push(units),
    express: (intent: Intent) => calls.push(intent),
    endText: () => calls.push("end"),
    interrupt: () => calls.push("cut"),
  }
  return { calls, reveal: createReveal(runtime, intents, { manual: true }) }
}

test("plain text alone voices the stream and expresses its declared intent", () => {
  const sounds: string[] = []
  const energy: number[] = []
  const runtime = createRuntime({
    creature: { behaviors: [], intents, babble: true },
    seed: 7,
    renderers: [
      {
        contract: 1,
        render(frame, events) {
          energy.push(frame.channels["affect.energy"]!)
          for (const event of events) sounds.push(event.kind)
        },
      },
    ],
  })
  const reveal = createReveal(runtime, intents)
  expect(reveal.push("Let me check. <fe").text).toBe("Let me check. ")
  expect(reveal.shown).toBe(14)
  expect(reveal.push("el curious clearly/>").text).toBe("")
  runtime.advance(0)
  runtime.advance(500)
  reveal.end()
  runtime.advance(1000)
  expect(sounds).toContain("syllable")
  expect(Math.max(...energy)).toBeGreaterThan(0)
})

const stream = "<look user/>🎉<feel curious clearly/>a<do wave/><look user/>"
test("every split gives the same offsets, drops and end at display time", () => {
  for (let split = 0; split <= stream.length; split++) {
    const { calls, reveal } = display()
    const parts = [
      reveal.push(stream.slice(0, split)),
      reveal.push(stream.slice(split)),
      reveal.end(),
    ]
    expect(parts.map((part) => part.text).join("")).toBe("🎉a")
    expect(parts.flatMap((part) => part.dropped)).toEqual([
      { offset: 3, tag: "<do wave/>", reason: "undeclared" },
    ])
    expect(calls).toEqual([])
    reveal.showTo(0)
    expect(calls).toEqual([look])
    reveal.showTo(1)
    expect(calls).toEqual([look, 1])
    reveal.showTo(2)
    reveal.showTo(1)
    reveal.showTo(2)
    expect(calls).toEqual([look, 1, 1, feel])
    reveal.showTo(3)
    reveal.showTo(3)
    expect(reveal.shown).toBe(3)
    expect(calls).toEqual([look, 1, 1, feel, 1, "end", look])
  }
})

test("late tags at the displayed offset fire immediately, even at zero", () => {
  const { calls, reveal } = display()
  reveal.showTo(0)
  reveal.push("<look user/>AB")
  expect(calls).toEqual([look])
  reveal.showTo(2)
  reveal.push("<look user/><look user/>")
  expect(calls).toEqual([look, 2, look, look])
  reveal.end()
  expect(calls.at(-1)).toBe("end")
})

test("a cut drops queued intents and the end, even after input finished", () => {
  const { calls, reveal } = display()
  reveal.push(stream)
  reveal.end()
  reveal.showTo(1)
  reveal.cut()
  reveal.showTo(3)
  expect(reveal.shown).toBe(1)
  expect(calls).toEqual([1, look, "cut"])
})

test("an empty text ends at its first display", () => {
  const { reveal, calls } = display()
  reveal.end()
  expect(calls).toEqual([])
  reveal.showTo(0)
  expect(calls).toEqual(["end"])
})

test("the count is a whole number within the stripped text", () => {
  const { reveal } = display()
  reveal.push("a<look user/>")
  for (const count of [-1, 0.5, 2, NaN])
    expect(() => reveal.showTo(count)).toThrow(RangeError)
})

test("arrival shows each release, including a held prefix at the end", () => {
  const calls: unknown[] = []
  const reveal = createReveal(
    {
      showText: (units) => calls.push(units),
      endText: () => calls.push("end"),
      express: (intent) => calls.push(intent),
      interrupt: () => calls.push("cut"),
    },
    intents
  )
  reveal.push("hi")
  reveal.push("<look user/>a<")
  expect(calls).toEqual([2, 1, look])
  expect(reveal.end().text).toBe("<")
  expect(calls).toEqual([2, 1, look, 1, "end"])
})

test("a cut drops a held prefix and admits no later chunk", () => {
  const { calls, reveal } = display()
  reveal.push("hello<")
  reveal.cut()
  expect(reveal.end().text).toBe("")
  expect(() => reveal.push("late")).toThrow()
  expect(calls).toEqual(["cut"])
})

const cheerful = {
  look: ["user"],
  feel: ["pleased"],
  emoji: { "😄": { emotion: "pleased", level: "clearly" } },
} as const
const grin = { verb: "feel", emotion: "pleased", level: "clearly" }

test.each([
  [undefined, "A😄😄B", 3, 5],
  ["keep", "A😄😄B", 3, 5],
  ["strip", "AB", 1, 1],
] as const)(
  "emojiDisplay %s fires each intent once its place is shown",
  (emojiDisplay, shown, feelAt, lookAt) => {
    const calls: unknown[] = []
    const reveal = createReveal(
      {
        showText: () => {},
        express: (intent) => calls.push([reveal.shown, intent]),
        endText: () => {},
        interrupt: () => {},
      },
      cheerful,
      { manual: true, emojiDisplay }
    )
    const parts = [reveal.push("A😄😄<look user/>B"), reveal.end()]
    expect(parts.map((part) => part.text).join("")).toBe(shown)
    for (let units = 0; units <= shown.length; units++) reveal.showTo(units)
    expect(calls).toEqual([
      [feelAt, grin],
      [lookAt, look],
    ])
  }
)

test("a cut drops the emoji not yet reached", () => {
  const calls: unknown[] = []
  const reveal = createReveal(
    {
      showText: () => {},
      express: (intent) => calls.push(intent),
      endText: () => {},
      interrupt: () => calls.push("cut"),
    },
    cheerful,
    { manual: true }
  )
  reveal.push("A😄B😄")
  reveal.showTo(3)
  reveal.cut()
  reveal.showTo(6)
  expect(calls).toEqual([grin, "cut"])
})
