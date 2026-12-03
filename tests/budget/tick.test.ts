import { readFileSync } from "node:fs"
import {
  createState,
  defaultTickHz,
  step,
  type LifecycleEvent,
} from "@openpet/core"
import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { eventsOf, loadFixture } from "../replay/replay.ts"

const seed = 7
const ticks = 10 * 60 * defaultTickHz
const budget: { maxWorkPerTick: number } = JSON.parse(
  readFileSync(new URL("tick-budget.json", import.meta.url), "utf8")
)

test("no tick of the demo creature through an error streak does more work than its baseline", () => {
  const events = eventsOf(loadFixture("error-streak"))
  let state = createState(creature, { seed, tickHz: defaultTickHz })
  let most = 0
  let next = 0
  const start = performance.now()
  for (let tick = 0; tick < ticks; tick++) {
    const due: LifecycleEvent[] = []
    const now = (tick * 1000) / defaultTickHz
    for (; next < events.length && events[next]!.atMs <= now; next++) {
      due.push(events[next]!.event)
    }
    const stepped = step(creature, state, { events: due, skippedTicks: 0 })
    state = stepped.state
    most = Math.max(most, stepped.work)
  }
  const meanUs = ((performance.now() - start) * 1000) / ticks
  expect(next, "every event of the fixture was sent").toBe(events.length)
  console.log(
    `Most work in one tick: ${most}, baseline ${budget.maxWorkPerTick}. Mean ${meanUs.toFixed(2)} µs per tick.`
  )

  expect(
    most,
    "Raise tests/budget/tick-budget.json in the change that grows the work on purpose."
  ).toBeLessThanOrEqual(budget.maxWorkPerTick)
})
