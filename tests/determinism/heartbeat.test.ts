import type { Frame } from "@openpet/contract"
import { blink, breathing, sigh, yawn } from "@openpet/behaviors"
import { createRuntime } from "@openpet/core"
import { record, serializeTimeline } from "@openpet/testing"
import { describe, expect, test } from "vitest"
import { faceOf } from "../filtered.ts"
import { firstDifference } from "../first-difference.ts"
import { serializeWithoutTime } from "../without-time.ts"

const creature = { behaviors: [breathing(), blink(), sigh(), yawn()] }
const seconds = 140

function timeline(seed: number, behaviors = creature.behaviors) {
  return serializeTimeline(record({ behaviors }, { seed, seconds }))
}

describe("the heartbeat creature", () => {
  test("gives a byte-identical timeline for the same seed", () => {
    expect(firstDifference(timeline(7), timeline(7))).toBeUndefined()
  })

  test("gives a different timeline for a different seed", () => {
    expect(timeline(7)).not.toBe(timeline(8))
  })

  test("gives the same timeline whatever the behavior order", () => {
    expect(
      firstDifference(
        timeline(7, [...creature.behaviors].reverse()),
        timeline(7)
      )
    ).toBeUndefined()
  })

  test("keeps no state outside a run: two runs interleaved match each alone", () => {
    const frames: Frame[][] = [[], []]
    const runtimes = [7, 8].map((seed, i) =>
      createRuntime({
        creature,
        seed,
        renderers: [{ contract: 1, render: (frame) => frames[i]!.push(frame) }],
      })
    )
    for (let now = 0; now <= seconds * 1000; now += 50) {
      for (const runtime of runtimes) runtime.advance(now)
    }
    for (const [i, seed] of [7, 8].entries()) {
      const alone = record(creature, { seed, seconds }).frames
      expect(frames[i]!.slice(0, alone.length)).toEqual(alone)
    }
  })

  test("matches the stored timeline on the face's channels", async () => {
    const recorded = record(creature, { seed: 7, seconds })
    const alone = record({ behaviors: [breathing()] }, { seed: 7, seconds })
    const sighing = recorded.frames.map(
      (frame, tick) =>
        frame.channels["face.breath"] !==
        alone.frames[tick]!.channels["face.breath"]
    )
    expect(sighing.includes(true), "it holds a sigh").toBe(true)
    expect(sighing.at(-1), "the sigh ends before the timeline").toBe(false)
    const yawning = recorded.frames.map(
      (frame) => frame.channels["face.mouthOpenness"]! > 0
    )
    expect(yawning.includes(true), "it holds a yawn").toBe(true)
    expect(yawning.at(-1), "the yawn ends before the timeline").toBe(false)
    await expect(serializeWithoutTime(faceOf(recorded))).toMatchFileSnapshot(
      "__snapshots__/heartbeat-seed-7.jsonl"
    )
  })
})
