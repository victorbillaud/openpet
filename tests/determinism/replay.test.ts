import type { Frame } from "@openpet/contract"
import {
  createState,
  defaultTickHz,
  step,
  type EngineState,
  type StepInput,
} from "@openpet/core"
import { serializeTimeline } from "@openpet/testing"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import {
  fixtureNames,
  loadFixture,
  replay,
  stepInputsOf,
  summarize,
} from "../replay/replay.ts"

describe.each(fixtureNames())("replaying %s with the demo creature", (name) => {
  const fixture = loadFixture(name)
  const first = replay(creature, fixture, 7)

  test("gives a byte-identical timeline twice", () => {
    expect(serializeTimeline(replay(creature, fixture, 7))).toBe(
      serializeTimeline(first)
    )
  })

  test("matches the stored timeline", async () => {
    await expect(summarize(first)).toMatchFileSnapshot(
      `__snapshots__/replay-${name}.jsonl`
    )
  })
})

describe.each(fixtureNames())("resuming %s", (name) => {
  const inputs: StepInput[] = [...stepInputsOf(loadFixture(name))]
  const run = (resumeAt: (tick: number, input: StepInput) => boolean) => {
    let state = createState(creature, { seed: 7, tickHz: defaultTickHz })
    const frames: Frame[] = []
    inputs.forEach((input, tick) => {
      if (resumeAt(tick, input)) {
        const saved = JSON.parse(JSON.stringify(state)) as EngineState
        expect(saved).toEqual(state)
        state = saved
      }
      const next = step(creature, state, input)
      state = next.state
      frames.push(next.frame)
    })
    return serializeTimeline({ seed: 7, tickHz: defaultTickHz, frames })
  }

  test("from a state saved as JSON every 1000 ticks and before each skipped gap gives the same timeline", () => {
    const resumed = run(
      (tick, input) => tick % 1000 === 0 || input.skippedTicks > 0
    )
    expect(resumed).toBe(run(() => false))
  })
})
