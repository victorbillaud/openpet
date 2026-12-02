import type { Frame } from "@openpet/contract"
import { blink, breathing } from "@openpet/behaviors"
import { createRuntime } from "@openpet/core"
import { record, serializeTimeline } from "@openpet/testing"
import { describe, expect, test } from "vitest"

const creature = { behaviors: [breathing(), blink()] }

function timeline(seed: number, behaviors = creature.behaviors) {
  return serializeTimeline(record({ behaviors }, { seed, seconds: 120 }))
}

describe("the heartbeat creature", () => {
  test("gives a byte-identical timeline for the same seed", () => {
    expect(timeline(7)).toBe(timeline(7))
  })

  test("gives a different timeline for a different seed", () => {
    expect(timeline(7)).not.toBe(timeline(8))
  })

  test("gives the same timeline whatever the behavior order", () => {
    expect(timeline(7, [...creature.behaviors].reverse())).toBe(timeline(7))
  })

  test("keeps no state outside a run: two runs interleaved match each alone", () => {
    const frames: Frame[][] = [[], []]
    const runtimes = [7, 8].map((seed, i) =>
      createRuntime({
        creature,
        seed,
        renderers: [{ render: (frame) => frames[i]!.push(frame) }],
      })
    )
    for (let now = 0; now < 60_000; now += 50) {
      for (const runtime of runtimes) runtime.advance(now)
    }
    const alone = (seed: number) =>
      record(creature, { seed, seconds: 60 }).frames.slice(0, 3598)
    expect(frames[0]).toEqual(alone(7))
    expect(frames[1]).toEqual(alone(8))
  })

  test("matches the stored timeline", async () => {
    await expect(
      serializeTimeline(record(creature, { seed: 7, seconds: 10 }))
    ).toMatchFileSnapshot("__snapshots__/heartbeat-seed-7.jsonl")
  })
})
