import { yawn } from "@openpet/behaviors"
import {
  createState,
  defaultTickHz,
  step,
  type Creature,
  type EngineState,
  type LifecycleEvent,
} from "@openpet/core"
import { expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"

const tickHz = defaultTickHz

/** Yawns about a second in, then not for a minute. */
const creature: Creature = {
  ...demo,
  behaviors: [
    ...demo.behaviors.filter(({ name }) => name !== "yawn"),
    yawn({ minIntervalMs: 1000, maxIntervalMs: 60_000 }),
  ],
}

test("while a yawn holds the eyes and mouth, a recovery plays nothing and its pool stays unplayed", () => {
  let state: EngineState = createState(creature, { seed: 7, tickHz })
  const advance = (events: readonly LifecycleEvent[] = []) => {
    state = step(creature, state, {
      events,
      intents: [],
      shown: [],
      skippedTicks: 0,
    }).state
  }
  const yawning = () => Object.hasOwn(state.claims, "yawn")

  while (!yawning()) advance()
  advance([
    { type: "tool.failed", id: "t1" },
    { type: "tool.started", id: "t2" },
  ])
  advance([{ type: "tool.succeeded", id: "t2" }])
  expect(yawning()).toBe(true)
  expect(state.player.play).toBeUndefined()
  expect(state.selection.pools).toEqual({})
  expect(state.memory.some(({ key }) => key.kind === "reaction")).toBe(false)

  while (yawning()) advance()
  advance([
    { type: "tool.failed", id: "t3" },
    { type: "tool.started", id: "t4" },
  ])
  advance([{ type: "tool.succeeded", id: "t4" }])
  expect(yawning()).toBe(false)
  expect(state.player.play?.clip).toMatch(/^(relief|brighten)$/)
})
