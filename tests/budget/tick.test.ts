import { readFileSync } from "node:fs"
import { createState, defaultTickHz, step } from "@openpet/core"
import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"

const seed = 7
const ticks = 10 * 60 * defaultTickHz
const budget: { maxWorkPerTick: number } = JSON.parse(
  readFileSync(new URL("tick-budget.json", import.meta.url), "utf8")
)

test("no tick of the demo creature does more work than its baseline", () => {
  let state = createState(creature, { seed, tickHz: defaultTickHz })
  let most = 0
  const start = performance.now()
  for (let i = 0; i < ticks; i++) {
    const next = step(creature, state)
    state = next.state
    most = Math.max(most, next.work)
  }
  const meanUs = ((performance.now() - start) * 1000) / ticks
  console.log(
    `Most work in one tick: ${most}, baseline ${budget.maxWorkPerTick}. Mean ${meanUs.toFixed(2)} µs per tick.`
  )

  expect(
    most,
    "Raise tests/budget/tick-budget.json in the change that grows the work on purpose."
  ).toBeLessThanOrEqual(budget.maxWorkPerTick)
})
