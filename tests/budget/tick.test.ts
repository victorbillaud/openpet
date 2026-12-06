import { readFileSync } from "node:fs"
import type { Frame } from "@openpet/contract"
import { createState, defaultTickHz, step } from "@openpet/core"
import type { Timeline } from "@openpet/testing"
import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import {
  fixtureNames,
  loadFixture,
  replay,
  stepInputsOf,
  summarize,
} from "../replay/replay.ts"

const seed = 7
const tickHz = defaultTickHz
const budget: { maxWorkPerTick: number } = JSON.parse(
  readFileSync(new URL("tick-budget.json", import.meta.url), "utf8")
)

test("no tick of the demo creature through any replay fixture does more work than its baseline", () => {
  let most = 0
  let ticks = 0
  const mostPerFixture: Record<string, number> = {}
  const start = performance.now()
  for (const name of fixtureNames()) {
    const fixture = loadFixture(name)
    let state = createState(creature, { seed, tickHz })
    const frames: Frame[] = []
    const events: Timeline["events"][number][] = []
    for (const input of stepInputsOf(creature, fixture, tickHz)) {
      const stepped = step(creature, state, input)
      state = stepped.state
      frames.push(stepped.frame)
      for (const event of stepped.events) {
        events.push({ tick: stepped.frame.tick, event })
      }
      mostPerFixture[name] = Math.max(mostPerFixture[name] ?? 0, stepped.work)
    }
    most = Math.max(most, mostPerFixture[name]!)
    ticks += frames.length
    expect(
      summarize({ seed, tickHz, frames, events }),
      `${name}: the step inputs match what the runtime gives the engine`
    ).toBe(summarize(replay(creature, fixture, seed, tickHz)))
  }
  const meanUs = ((performance.now() - start) * 1000) / ticks
  console.log(
    `Most work in one tick: ${most}, baseline ${budget.maxWorkPerTick}. Mean ${meanUs.toFixed(2)} µs per tick, replay included.`,
    mostPerFixture
  )

  expect(
    most,
    "Raise tests/budget/tick-budget.json in the change that grows the work on purpose."
  ).toBeLessThanOrEqual(budget.maxWorkPerTick)
}, 60_000)
