import { readFileSync } from "node:fs"
import type { Frame } from "@openpet/contract"
import {
  createState,
  defaultTickHz,
  msToTicks,
  step,
  type LifecycleEvent,
  type StepInput,
} from "@openpet/core"
import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import {
  eventsOf,
  fixtureNames,
  hostStepMs,
  loadFixture,
  replay,
  summarize,
  type Fixture,
} from "../replay/replay.ts"

const seed = 7
const tickHz = defaultTickHz
const runtimeLongGapMs = 2000
const budget: { maxWorkPerTick: number } = JSON.parse(
  readFileSync(new URL("tick-budget.json", import.meta.url), "utf8")
)

/** The step inputs the runtime gives the engine while `replay` drives it. */
function* inputsOf(fixture: Fixture): Generator<StepInput> {
  const events = eventsOf(fixture)
  const hidden = fixture.hidden ?? []
  const longGap = msToTicks(runtimeLongGapMs, tickHz)
  let pending: LifecycleEvent[] = []
  let tick = 0
  let skipped = 0
  let next = 0
  for (let now = 0; now <= fixture.seconds * 1000; now += hostStepMs) {
    for (; next < events.length && events[next]!.atMs <= now; next++) {
      pending.push(events[next]!.event)
    }
    if (hidden.some(([from, to]) => from <= now && now < to)) continue
    const elapsed = Math.floor((now * tickHz) / 1000)
    const behind = elapsed - skipped + 1 - tick
    let skippedTicks = behind > longGap ? behind - 1 : 0
    skipped += skippedTicks
    for (; tick <= elapsed - skipped; tick++) {
      yield { events: pending, skippedTicks }
      pending = []
      skippedTicks = 0
    }
  }
}

test("no tick of the demo creature through any replay fixture does more work than its baseline", () => {
  let most = 0
  let ticks = 0
  const mostPerFixture: Record<string, number> = {}
  const start = performance.now()
  for (const name of fixtureNames()) {
    const fixture = loadFixture(name)
    let state = createState(creature, { seed, tickHz })
    const frames: Frame[] = []
    for (const input of inputsOf(fixture)) {
      const stepped = step(creature, state, input)
      state = stepped.state
      frames.push(stepped.frame)
      mostPerFixture[name] = Math.max(mostPerFixture[name] ?? 0, stepped.work)
    }
    most = Math.max(most, mostPerFixture[name]!)
    ticks += frames.length
    expect(
      summarize({ seed, tickHz, frames }),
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
