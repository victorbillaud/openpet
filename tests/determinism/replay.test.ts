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
import { creature as starter } from "../../examples/starter/creature.ts"
import { firstDifference } from "../first-difference.ts"
import { displayedPerSecond, inputsOf } from "../replay/inputs.ts"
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

  test("gives a byte-identical timeline and the same events twice", () => {
    const second = replay(creature, fixture, 7)
    expect(
      firstDifference(serializeTimeline(second), serializeTimeline(first))
    ).toBeUndefined()
    expect(
      firstDifference(serializeEvents(second), serializeEvents(first))
    ).toBeUndefined()
  })

  test("matches the stored timeline", async () => {
    await expect(summarize(first)).toMatchFileSnapshot(
      `__snapshots__/replay-${name}.jsonl`
    )
  })
})

test.each(fixtureNames())(
  "replaying %s with the starter creature gives the same frames and events twice",
  (name) => {
    const [first, second] = [1, 2].map(() =>
      replay(starter, loadFixture(name), 7)
    )
    expect(
      firstDifference(serializeTimeline(second!), serializeTimeline(first!))
    ).toBeUndefined()
    expect(
      firstDifference(serializeEvents(second!), serializeEvents(first!))
    ).toBeUndefined()
  }
)

const withText = fixtureNames().filter((name) => loadFixture(name).text)

describe.each(withText)("streaming the text of %s", (name) => {
  const fixture = loadFixture(name)
  const whole = Math.max(...fixture.text!.map(([, text]) => text.length))
  test.each([1, 2, 3, 5, whole])(
    "in chunks of %i characters gives the same timeline, the same events and the same inputs",
    (chunk) => {
      const chunked = replay(creature, fixture, 7, defaultTickHz, chunk)
      expect(
        firstDifference(
          serializeTimeline(chunked),
          serializeTimeline(first(name))
        )
      ).toBeUndefined()
      expect(
        firstDifference(serializeEvents(chunked), serializeEvents(first(name)))
      ).toBeUndefined()
      const inputs = (chunk?: number) =>
        JSON.stringify(inputsOf(creature, fixture, chunk).inputs)
      expect(firstDifference(inputs(chunk), inputs())).toBeUndefined()
    }
  )

  test("shows each text one code unit at a time, when it reaches it, then ends it", () => {
    const { inputs, texts } = inputsOf(creature, fixture)
    const ends = inputs.flatMap(({ atMs, input }, at) =>
      "ended" in input ? [{ atMs, at }] : []
    )
    const whole = texts.filter(({ cutAtMs }) => cutAtMs === undefined)
    expect(ends).toHaveLength(whole.length)
    whole.forEach(({ atMs: startMs, text }, i) => {
      const end = ends.find(
        ({ atMs }) =>
          atMs === startMs + (text.length * 1000) / displayedPerSecond
      )!
      expect(end, `the end of text ${i}`).toBeDefined()
      expect(inputs[end.at - 1]!.input).toEqual({ shown: 1 })
    })
    const shown = inputs.filter(({ input }) => "shown" in input)
    const unitsBefore = ({ atMs, text, cutAtMs }: (typeof texts)[number]) =>
      [...Array(text.length).keys()].filter(
        (unit) =>
          cutAtMs === undefined ||
          atMs + ((unit + 1) * 1000) / displayedPerSecond < cutAtMs
      ).length
    expect(shown).toHaveLength(
      texts.reduce((sum, text) => sum + unitsBefore(text), 0)
    )
    for (const { input } of shown) expect(input).toEqual({ shown: 1 })
  })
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
