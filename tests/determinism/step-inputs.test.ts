import { record, serializeTimeline } from "@openpet/testing"
import type { StepInput } from "@openpet/core"
import { describe, expect, test, vi } from "vitest"
import { creature } from "../../demos/creature.ts"
import { firstDifference } from "../first-difference.ts"
import { inputsOf } from "../replay/inputs.ts"
import {
  loadFixture,
  replay,
  stepInputsOf,
  type Fixture,
} from "../replay/replay.ts"

/** Every input the runtime hands the engine, taken without keeping the states. */
const given = vi.hoisted((): StepInput[] => [])
vi.mock(import("../../packages/core/src/engine.ts"), async (original) => {
  const engine = await original()
  return {
    ...engine,
    step: (creature, state, input) => {
      given.push(input!)
      return engine.step(creature, state, input)
    },
  }
})

const lines = (inputs: readonly StepInput[]) =>
  inputs.map((input) => JSON.stringify(input)).join("\n")

/**
 * A feel queued just before a `session.start` on its tick, a text the
 * `session.start` cuts, and one a hidden range longer than the long gap cuts.
 */
const cut: Fixture = {
  seconds: 12,
  hidden: [[5500, 8000]],
  events: [
    [0, "session.start"],
    [1000, "turn.started", "t1"],
    [3000, "session.start"],
    [10_000, "turn.ended", "t1"],
  ],
  text: [
    [
      1500,
      "A text the restart cuts in the middle, and it goes on showing. ".repeat(
        2
      ),
    ],
    [2990, "<feel curious clearly/>Queued before the restart."],
    [5000, "One the hidden range cuts. ".repeat(6)],
  ],
}

const names = [
  "approval-return",
  "do-tags",
  "hidden-tab",
  "interrupt",
  "text-across-hidden-tab",
  "text-cut-by-restart",
]

describe.each([
  ...names.map((name) => [name, loadFixture(name)] as const),
  ["a text cut by a restart and a hidden range", cut] as const,
])("replaying %s", (_, fixture) => {
  test("stepInputsOf gives the engine what the runtime gives it", () => {
    given.length = 0
    replay(creature, fixture, 7)
    expect(
      firstDifference(lines(given), lines([...stepInputsOf(creature, fixture)]))
    ).toBeUndefined()
  })
})

test("a text stops at the earliest interrupt after it, however the fixture lists them", () => {
  const fixture = loadFixture("interrupt")
  const sorted = inputsOf(creature, { ...fixture, interrupts: [3000, 12_000] })
  expect(sorted.texts[0]!.cutAtMs).toBe(3000)
  expect(
    inputsOf(creature, { ...fixture, interrupts: [12_000, 3000] })
  ).toEqual(sorted)
})

test("the cut fixture drops shown text and an intent, and keeps the end the hidden range cut", () => {
  given.length = 0
  replay(creature, cut, 7)
  const shown = given.flatMap((input) => input.shown)
  const { texts } = inputsOf(creature, cut)
  expect(
    given.filter((input) => input.skippedTicks > 0).map((input) => input.shown)
  ).toEqual([[{ units: 0, ended: true }]])
  expect(shown.reduce((sum, { units }) => sum + units, 0)).toBeLessThan(
    texts.reduce((sum, { text }) => sum + text.length, 0)
  )
  expect(given.flatMap((input) => input.intents)).toEqual([])
})

test("the recorder delivers and logs effective changes on adjacent ticks inside one host batch", () => {
  given.length = 0
  const timeline = record(creature, {
    seed: 7,
    seconds: 0.1,
    tickHz: 60,
    presence: [
      [0, "here"],
      [1, "here"],
      [2, "here"],
      [2, "away"],
      [3, "unsure"],
      [6, "away"],
      [-1, "away"],
    ],
  })
  const changes = [
    [0, "here"],
    [2, "away"],
    [3, "unsure"],
  ]
  expect(given.slice(0, 6).map((input) => input.presence)).toEqual([
    "here",
    undefined,
    "away",
    "unsure",
    undefined,
    undefined,
  ])
  expect(timeline.presence).toEqual(changes)
  expect(JSON.parse(serializeTimeline(timeline).split("\n")[0]!)).toEqual({
    seed: 7,
    tickHz: 60,
    presence: changes,
  })
})

test("replay records only effective levels, even with repeated reports inside a gap", () => {
  const fixture: Fixture = {
    seconds: 5,
    hidden: [[100, 4000]],
    events: [[2000, "session.start"]],
    interrupts: [500],
    presence: [
      [0, "here"],
      [50, "here"],
      [500, "here"],
      [1000, "away"],
      [2000, "away"],
      [4100, "here"],
      [4100, "away"],
      [4500, "unsure"],
    ],
  }
  given.length = 0
  const result = replay(creature, fixture, 7)
  const changes = [
    [0, "here"],
    [4, "away"],
    [32, "unsure"],
  ]
  expect(result.presence).toEqual(changes)
  expect(
    result.sent.flatMap((input) =>
      "presence" in input ? [[input.tick, input.presence]] : []
    )
  ).toEqual(changes)
  expect(
    given.flatMap(({ presence }, tick) => (presence ? [[tick, presence]] : []))
  ).toEqual(changes)
  expect([...stepInputsOf(creature, fixture)]).toEqual(given)
})

test("the first visible advance sets the clock for queued and later presence reports", () => {
  const fixture: Fixture = {
    seconds: 2,
    hidden: [[0, 1000]],
    events: [],
    presence: [
      [200, "away"],
      [1100, "here"],
    ],
  }
  given.length = 0
  const result = replay(creature, fixture, 7)
  expect(result.frames).toHaveLength(61)
  expect(result.presence).toEqual([
    [0, "away"],
    [4, "here"],
  ])
  const inputs = [...stepInputsOf(creature, fixture)]
  expect(inputs).toHaveLength(given.length)
  expect(inputs).toEqual(given)
})
