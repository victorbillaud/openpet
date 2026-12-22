import {
  createState,
  step,
  type EngineState,
  type LifecycleEvent,
} from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"

const tickHz = 60

/** The demo creature's state after each tick, one list of events a tick. */
function run(log: readonly (readonly LifecycleEvent[])[]): EngineState[] {
  let state = createState(creature, { seed: 7, tickHz })
  return log.map((events) => {
    state = step(creature, state, {
      events,
      intents: [],
      shown: [],
      skippedTicks: 0,
    }).state
    return state
  })
}

const event = (type: LifecycleEvent["type"], id: string) =>
  ({ type, id }) as LifecycleEvent
const causes = (state: EngineState) =>
  state.affect.impulses.map(({ cause }) => cause.type)
const held = (state: EngineState, type: LifecycleEvent["type"]) =>
  state.affect.impulses.find(({ cause }) => cause.type === type)?.hold

describe("the demo creature's outcomes", () => {
  test.each([
    ["tool.started", "tool.ended"],
    ["tool.started", "tool.cancelled"],
    ["approval.requested", "approval.granted"],
    ["approval.requested", "approval.denied"],
    ["turn.started", "turn.cancelled"],
  ] as const)("a %s ended by %s gives the end no impulse", (start, end) => {
    const [, ended] = run([[event(start, "x")], [event(end, "x")]])
    expect(causes(ended!)).toEqual([start])
  })

  test.each([
    ["approval.requested", "approval.granted"],
    ["approval.requested", "approval.denied"],
    ["turn.started", "turn.ended"],
    ["turn.started", "turn.failed"],
    ["turn.started", "turn.cancelled"],
  ] as const)("a %s's hold falls on %s", (start, end) => {
    const [open, ended] = run([[event(start, "x")], [event(end, "x")]])
    expect(held(open!, start)).toBeDefined()
    expect(held(ended!, start)).toBeUndefined()
  })

  test("a failed turn moves the affect as a failed tool does", () => {
    const impulse = (type: "tool.failed" | "turn.failed") => {
      const [state] = run([[event(type, "x")]])
      const { pleasantness, energy } = state!.affect.impulses[0]!
      return { pleasantness, energy }
    }
    expect(impulse("turn.failed")).toEqual(impulse("tool.failed"))
  })

  test("failed turns never fire failingRepeatedly", () => {
    const states = run(
      Array.from({ length: 5 }, (_, i) => [event("turn.failed", `t${i}`)])
    )
    expect(states.at(-1)!.memory).toEqual([])
  })
})
