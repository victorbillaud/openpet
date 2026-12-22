import type { TimedEvent } from "@openpet/contract"
import { nextRandom, type Behavior } from "@openpet/core"
import { describe, expect, test, vi } from "vitest"
import { record, serializeEvents, serializeTimeline } from "../src/index.ts"

/** The step publishes no event yet, so every renderer gets one with each frame from tick 3. */
const eventAt = (tick: number): TimedEvent => ({
  kind: "cancel",
  id: `cancel ${tick}`,
  timeMs: tick,
  payload: { target: "syllable" },
})
vi.mock(import("@openpet/core"), async (original) => {
  const core = await original()
  return {
    ...core,
    createRuntime: (options) =>
      core.createRuntime({
        ...options,
        renderers: options.renderers.map((renderer) => ({
          contract: 1,
          render: (frame, events) =>
            renderer.render(
              frame,
              frame.tick < 3 ? events : [...events, eventAt(frame.tick)]
            ),
        })),
      }),
  }
})

function noise(name: string): Behavior<{ seed: number }> {
  return {
    name,
    channels: {
      [`body.${name}`]: {
        range: [0, 1],
        blend: "add",
        interpolation: "linear",
      },
    },
    init: (seed) => ({ seed }),
    step: (state) => {
      const { value, seed } = nextRandom(state.seed)
      return { state: { seed }, values: { [`body.${name}`]: value } }
    },
  }
}

describe("the recorder", () => {
  test("records one frame per tick for the whole duration", () => {
    const timeline = record(
      { behaviors: [noise("a")] },
      { seed: 1, seconds: 2, tickHz: 60 }
    )
    expect(timeline.frames.map((f) => f.tick)).toEqual(
      Array.from({ length: 120 }, (_, i) => i)
    )
  })

  test("writes a header line, then one line per frame", () => {
    const text = serializeTimeline(
      record({ behaviors: [noise("a")] }, { seed: 3, seconds: 1, tickHz: 10 })
    )
    const lines = text.trimEnd().split("\n")
    expect(lines).toHaveLength(11)
    expect(JSON.parse(lines[0]!)).toEqual({ seed: 3, tickHz: 10 })
    const { channels, ...first } = JSON.parse(lines[1]!)
    expect(first).toEqual({ tick: 0, timeMs: 0 })
    expect(channels).toMatchObject({
      "affect.energy": 0,
      "affect.pleasantness": 0,
      "body.a": expect.any(Number),
    })
    expect(JSON.parse(lines[2]!)).toMatchObject({ tick: 1, timeMs: 100 })
  })

  test("writes the same bytes whatever the behavior order", () => {
    const options = { seed: 5, seconds: 1 }
    expect(
      serializeTimeline(
        record({ behaviors: [noise("a"), noise("b")] }, options)
      )
    ).toBe(
      serializeTimeline(
        record({ behaviors: [noise("b"), noise("a")] }, options)
      )
    )
  })

  test("keeps each event with the tick of its frame, in order, and none past the last frame", () => {
    const timeline = record(
      { behaviors: [noise("a")] },
      { seed: 1, seconds: 0.1, tickHz: 60 }
    )
    expect(timeline.frames.at(-1)!.tick).toBe(5)
    expect(timeline.events).toEqual(
      [3, 4, 5].map((tick) => ({ tick, event: eventAt(tick) }))
    )
  })

  test("writes one line per event with its tick, and nothing without events", () => {
    const timeline = record(
      { behaviors: [noise("a")] },
      { seed: 1, seconds: 0.5, tickHz: 10 }
    )
    expect(serializeEvents(timeline)).toBe(
      '{"tick":3,"event":{"kind":"cancel","id":"cancel 3","timeMs":3,"payload":{"target":"syllable"}}}\n' +
        '{"tick":4,"event":{"kind":"cancel","id":"cancel 4","timeMs":4,"payload":{"target":"syllable"}}}\n'
    )
    expect(serializeEvents({ ...timeline, events: [] })).toBe("")
  })

  test("writes the frames alone, whatever the events", () => {
    const timeline = record(
      { behaviors: [noise("a")] },
      { seed: 1, seconds: 1, tickHz: 10 }
    )
    expect(serializeTimeline(timeline)).toBe(
      serializeTimeline({ ...timeline, events: [] })
    )
  })
})
