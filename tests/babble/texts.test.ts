import type { Syllable } from "@openpet/contract"
import {
  babbleDefaults,
  defaultTickHz,
  msToTicks,
  planningHorizonMs,
} from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import { fixtureNames, loadFixture, perFixture } from "../replay/replay.ts"
import { babbleOutlastsText, type SpokenText } from "./anti-patterns.ts"
import { stepped, syllablesOf, textsOf } from "./stepped.ts"

const tickHz = defaultTickHz
const ticks = (ms: number) => msToTicks(ms, tickHz)
const withText = fixtureNames().filter((name) => loadFixture(name).text)
const steppedOf = perFixture((name) => stepped(demo, loadFixture(name)))

describe.each(withText)("replaying %s", (name) => {
  test("babble never outlasts its text", () => {
    const texts = textsOf(steppedOf(name))
    expect(texts.some(({ syllables }) => syllables.length > 0)).toBe(true)
    expect(babbleOutlastsText(texts)).toEqual([])
  })
})

describe("the babble-outlasts-the-text check", () => {
  const syllable = (timeMs: number, lengthMs: number) => ({
    timeMs,
    payload: { lengthMs, role: "passing", pitchStep: 0 } satisfies Syllable,
  })

  test("lets a syllable end exactly `endTailMs` after its text, and a text sum to exactly `maxBabbleLengthMs`", () => {
    const texts: SpokenText[] = [
      { endedMs: 1000, syllables: [syllable(1800, 200)] },
      {
        endedMs: 5000,
        syllables: [syllable(3000, 1250), syllable(4250, 1250)],
      },
    ]
    expect(babbleOutlastsText(texts)).toEqual([])
  })

  test("catches a syllable that ends past the tail", () => {
    const late = { endedMs: 1000, syllables: [syllable(1800, 201)] }
    expect(babbleOutlastsText([late])).toEqual([late])
  })

  test("catches a text whose syllables sum past the longest babble, ended or not", () => {
    const long = { syllables: [syllable(0, 1250), syllable(1250, 1251)] }
    expect(babbleOutlastsText([long])).toEqual([long])
  })
})

test("long-answer reaches the cap: its opening sums to within one syllable under it, then nothing until the closing figure", () => {
  const replayed = steppedOf("long-answer")
  const end = replayed.findIndex(({ input }) =>
    input.shown.some(({ ended }) => ended)
  )
  const syllables = syllablesOf(replayed)
  const opening = syllables.filter(({ index }) => index < end)
  const closing = syllables.filter(({ index }) => index >= end)
  const cap = ticks(babbleDefaults.capMs)
  const spent = opening.reduce((sum, { ticks }) => sum + ticks, 0)
  expect(spent).toBeLessThanOrEqual(cap)
  expect(cap - spent).toBeLessThan(ticks(babbleDefaults.accentedMs[1]))
  expect(closing.map(({ event }) => event.payload.role)).toEqual([
    "passing",
    "ending",
  ])
  const last = opening.at(-1)!
  expect(closing[0]!.onset).toBeGreaterThanOrEqual(
    replayed[end]!.now + ticks(planningHorizonMs)
  )
  const silence = replayed.filter(
    ({ now }) => now >= last.onset + last.ticks && now <= replayed[end]!.now
  )
  expect(silence.length).toBeGreaterThan(5 * tickHz)
  expect(
    silence.every(({ frame }) => frame.channels["face.mouthOpenness"] === 0)
  ).toBe(true)
})
