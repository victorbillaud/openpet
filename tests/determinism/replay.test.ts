import type { Frame } from "@openpet/contract"
import {
  createState,
  defaultTickHz,
  step,
  type EngineState,
  type StepInput,
} from "@openpet/core"
import {
  serializeEvents,
  serializeTimeline,
  type Timeline,
} from "@openpet/testing"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { firstDifference } from "../first-difference.ts"
import {
  fixtureNames,
  loadFixture,
  replay,
  stepInputsOf,
  summarize,
} from "../replay/replay.ts"

const first = (name: string) => replay(creature, loadFixture(name), 7)

describe.each(fixtureNames())("replaying %s with the demo creature", (name) => {
  const fixture = loadFixture(name)
  const first = replay(creature, fixture, 7)

  test("gives a byte-identical timeline twice", () => {
    expect(
      firstDifference(
        serializeTimeline(replay(creature, fixture, 7)),
        serializeTimeline(first)
      )
    ).toBeUndefined()
  })

  test("matches the stored timeline", async () => {
    await expect(summarize(first)).toMatchFileSnapshot(
      `__snapshots__/replay-${name}.jsonl`
    )
  })
})

const withText = fixtureNames().filter((name) => loadFixture(name).text)

describe.each(withText)("streaming the text of %s", (name) => {
  const fixture = loadFixture(name)
  const whole = Math.max(...fixture.text!.map(([, text]) => text.length))
  const timeline = (chunk: number) =>
    serializeTimeline(replay(creature, fixture, 7, defaultTickHz, chunk))

  test.each([1, 2, 3, 5, whole])(
    "in chunks of %i characters gives the same timeline",
    (chunk) => {
      expect(
        firstDifference(timeline(chunk), serializeTimeline(first(name)))
      ).toBeUndefined()
    }
  )
})

describe.each(fixtureNames())("resuming %s", (name) => {
  const inputs: StepInput[] = [...stepInputsOf(creature, loadFixture(name))]
  const run = (resumeAt: (tick: number, input: StepInput) => boolean) => {
    let state = createState(creature, { seed: 7, tickHz: defaultTickHz })
    const frames: Frame[] = []
    const events: Timeline["events"][number][] = []
    inputs.forEach((input, tick) => {
      if (resumeAt(tick, input)) {
        const saved = JSON.parse(JSON.stringify(state)) as EngineState
        expect(saved).toEqual(state)
        state = saved
      }
      const next = step(creature, state, input)
      state = next.state
      frames.push(next.frame)
      for (const event of next.events) {
        events.push({ tick: next.frame.tick, event })
      }
    })
    const timeline = { seed: 7, tickHz: defaultTickHz, frames, events }
    return serializeTimeline(timeline) + serializeEvents(timeline)
  }

  // Breathing paces a drawn breath on its first step, so one short fixture
  // saves at every tick to land between the draw and the pacing. do-tags does
  // too, to save on a cued play and inside a reaction's and a `do`'s.
  const everyTick = name === "failure-fades-under-feel" || name === "do-tags"

  test("from a state saved as JSON every 1000 ticks, before each skipped gap, or at every tick of two fixtures gives the same timeline and events", () => {
    const resumed = run(
      (tick, input) => everyTick || tick % 1000 === 0 || input.skippedTicks > 0
    )
    expect(
      firstDifference(
        resumed,
        run(() => false)
      )
    ).toBeUndefined()
  })
})
