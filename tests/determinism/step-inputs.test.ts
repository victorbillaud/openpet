import type { StepInput } from "@openpet/core"
import { describe, expect, test, vi } from "vitest"
import { creature } from "../../demos/creature.ts"
import { firstDifference } from "../first-difference.ts"
import { inputsOf } from "../replay/inputs.ts"
import {
  fixtureNames,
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

describe.each([
  ...fixtureNames().map((name) => [name, loadFixture(name)] as const),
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
