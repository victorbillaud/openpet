import { readFileSync } from "node:fs"
import {
  createState,
  defaultTickHz,
  step,
  type Behavior,
  type Creature,
} from "@openpet/core"
import { expect, test } from "vitest"
import { creature } from "../../demos/terminal/creature.ts"

const seed = 7
const ticks = 10 * 60 * defaultTickHz
const budget: { maxWorkPerTick: number } = JSON.parse(
  readFileSync(new URL("tick-budget.json", import.meta.url), "utf8")
)

function counted(creature: Creature, work: { count: number }): Creature {
  return {
    behaviors: creature.behaviors.map((behavior): Behavior => ({
      ...behavior,
      step(state, input) {
        work.count++
        const next = behavior.step(state, input)
        const values = new Proxy(next.values, {
          get(target, key) {
            work.count++
            return Reflect.get(target, key)
          },
        })
        return { ...next, values }
      },
    })),
  }
}

function run(creature: Creature, onTick: () => void) {
  let state = createState(creature, { seed, tickHz: defaultTickHz })
  for (let i = 0; i < ticks; i++) {
    state = step(creature, state).state
    onTick()
  }
}

test("no tick of the demo creature steps behaviors or reads proposals more times than its baseline", () => {
  const work = { count: 0 }
  let most = 0
  run(counted(creature, work), () => {
    most = Math.max(most, work.count)
    work.count = 0
  })

  const start = performance.now()
  run(creature, () => {})
  const meanUs = ((performance.now() - start) * 1000) / ticks
  console.log(
    `Most work in one tick: ${most}, baseline ${budget.maxWorkPerTick}. Mean ${meanUs.toFixed(2)} µs per tick.`
  )

  expect(
    most,
    "Raise tests/budget/tick-budget.json in the change that grows the work on purpose."
  ).toBeLessThanOrEqual(budget.maxWorkPerTick)
})
