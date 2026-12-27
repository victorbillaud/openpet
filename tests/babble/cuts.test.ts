import { beforeAll, describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import { loadFixture, perFixture } from "../replay/replay.ts"
import { stepped, syllablesOf, type Stepped } from "./stepped.ts"

const cutFixtures = [
  "interrupt",
  "text-cut-by-restart",
  "text-across-hidden-tab",
  "long-answer",
  "do-tags",
]
const steppedOf = perFixture((name) => stepped(demo, loadFixture(name)))

const restarts = (stepped: Stepped) =>
  stepped.input.events.some(({ type }) => type === "session.start")

/** A `session.start` or the user's interrupt. */
const cutsAtNow = (stepped: Stepped) =>
  restarts(stepped) || stepped.input.interrupted === true

/**
 * What each tick cancels, from the timeline and the interrupts: on
 * `session.start` and on an interrupt, the syllables timed at its tick or
 * later, and on a wake tick, those timed inside the gap. Only syllables
 * published before and not cancelled yet, in the order they were published.
 */
function namedCancels(ticks: readonly Stepped[]): string[][] {
  const syllables = syllablesOf(ticks)
  const cancelled = new Set<string>()
  return ticks.map((stepped, index) => {
    const { now, input } = stepped
    const named = syllables
      .filter(
        ({ index: published, event, onset }) =>
          published < index &&
          !cancelled.has(event.id) &&
          ((cutsAtNow(stepped) && onset >= now) ||
            (input.skippedTicks > 0 &&
              now - input.skippedTicks <= onset &&
              onset < now))
      )
      .map(({ event }) => event.id)
    for (const id of named) cancelled.add(id)
    return named
  })
}

describe.each(cutFixtures)("babble's events replaying %s", (name) => {
  let ticks: Stepped[]
  beforeAll(() => {
    ticks = steppedOf(name)
  })

  test("cancel exactly the syllables each session.start, interrupt and wake tick names, before any new syllable of the tick", () => {
    const named = namedCancels(ticks)
    ticks.forEach(({ events }, index) => {
      const kinds = events.map(({ kind }) => kind)
      const first = kinds.indexOf("syllable")
      if (first >= 0) expect(kinds.slice(first)).not.toContain("cancel")
      const targets = events.flatMap((event) =>
        event.kind === "cancel" ? [event.payload.target] : []
      )
      expect(targets, `tick ${index}`).toEqual(named[index])
    })
  })

  test("never reuse an id", () => {
    const ids = ticks.flatMap(({ events }) => events.map(({ id }) => id))
    expect(new Set(ids).size).toBe(ids.length)
  })
})

test("text-cut-by-restart: the restart cancels a planned syllable, and the text showing after it speaks again", () => {
  const ticks = steppedOf("text-cut-by-restart")
  const restart = ticks.findIndex(
    (stepped, index) => index > 0 && restarts(stepped)
  )
  expect(
    ticks[restart]!.events.filter(({ kind }) => kind === "cancel").length
  ).toBeGreaterThan(0)
  const end = ticks.findIndex(({ input }) =>
    input.shown.some(({ ended }) => ended)
  )
  expect(end).toBeGreaterThan(restart)
  const reopened = syllablesOf(ticks).filter(
    ({ index }) => index > restart && index < end
  )
  expect(reopened.length).toBeGreaterThan(0)
})

test("interrupt: the interrupt cancels a planned syllable, and its text gets no closing figure", () => {
  const ticks = steppedOf("interrupt")
  const cut = ticks.findIndex(({ input }) => input.interrupted)
  expect(
    ticks[cut]!.events.filter(({ kind }) => kind === "cancel").length
  ).toBeGreaterThan(0)
  const next = ticks.findIndex(
    ({ input }, index) => index > cut && input.shown.length > 0
  )
  expect(next).toBeGreaterThan(cut)
  expect(
    syllablesOf(ticks).filter(({ index }) => index >= cut && index < next)
  ).toEqual([])
})

test("text-across-hidden-tab: the wake tick cancels a syllable timed inside the gap", () => {
  const ticks = steppedOf("text-across-hidden-tab")
  const wakes = ticks.filter(({ input }) => input.skippedTicks > 0)
  expect(wakes).toHaveLength(1)
  expect(
    wakes[0]!.events.filter(({ kind }) => kind === "cancel").length
  ).toBeGreaterThan(0)
})
