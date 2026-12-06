import { nextRandom, type Behavior } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { record, serializeTimeline } from "../src/index.ts"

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
    expect(JSON.parse(lines[1]!)).toEqual({
      tick: 0,
      timeMs: 0,
      channels: {
        "affect.energy": 0,
        "affect.pleasantness": 0,
        "body.a": expect.any(Number),
      },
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
})
