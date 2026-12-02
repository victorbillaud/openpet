import { createState, msToTicks, step } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { yawn, yawnDefaults } from "../src/index.ts"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
const { fadeInMs, holdMs, fadeOutMs, eyeOpenness, mouthOpenness } = yawnDefaults
const yawnLength = ticks(fadeInMs) + ticks(holdMs) + ticks(fadeOutMs)

function run(seed: number, seconds: number) {
  const creature = { behaviors: [yawn()] }
  let state = createState(creature, { seed, tickHz })
  const frames: { eyes: number; mouth: number; holding: boolean }[] = []
  for (let i = 0; i < seconds * tickHz; i++) {
    const next = step(creature, state)
    frames.push({
      eyes: next.frame.channels["face.eyeOpenness"]!,
      mouth: next.frame.channels["face.mouthOpenness"]!,
      holding: Object.hasOwn(state.claims, "yawn"),
    })
    state = next.state
  }
  return frames
}

function runsWhere<T>(items: readonly T[], hit: (item: T) => boolean) {
  const runs: number[][] = []
  items.forEach((item, i) => {
    if (!hit(item)) return
    if (i > 0 && hit(items[i - 1]!)) runs.at(-1)!.push(i)
    else runs.push([i])
  })
  return runs
}

describe("yawn's bounds can be tuned, not switched off", () => {
  test.each([
    ["an instant fade in", { fadeInMs: 0 }],
    ["no hold", { holdMs: 0 }],
    ["an instant fade out", { fadeOutMs: 0 }],
    ["no wait", { minIntervalMs: 0 }],
    ["a minimum above the maximum", { minIntervalMs: 200_000 }],
    ["eyes that stay open", { eyeOpenness: 1 }],
    ["a mouth that stays closed", { mouthOpenness: 0 }],
    ["a mouth that can't widen in the hold", { mouthOpenness: 1 }],
  ])("rejects %s", (_, options) => {
    expect(() => yawn(options)).toThrow()
  })

  test("accepts tuned bounds", () => {
    expect(() =>
      yawn({ minIntervalMs: 30_000, maxIntervalMs: 60_000 })
    ).not.toThrow()
  })
})

describe.each([1, 2, 3])("yawning over an hour, seed %i", (seed) => {
  const frames = run(seed, 3600)
  const yawns = runsWhere(frames, (frame) => frame.holding)

  test("rests with the eyes open and the mouth closed whenever it doesn't hold its claim", () => {
    const resting = frames.filter((frame) => !frame.holding)
    expect(resting.every(({ eyes, mouth }) => eyes === 1 && mouth === 0)).toBe(
      true
    )
  })

  test("yawns for its whole claim and is back at rest exactly by its last tick", () => {
    expect(yawns.length).toBeGreaterThan(10)
    for (const run of yawns) {
      expect(run).toHaveLength(yawnLength)
      expect(frames[run.at(-1)!]).toMatchObject({ eyes: 1, mouth: 0 })
      expect(run.slice(0, -1).every((tick) => frames[tick]!.mouth > 0)).toBe(
        true
      )
    }
  })

  test("closes the eyes to its setting and opens the mouth fully", () => {
    for (const run of yawns) {
      const eyes = run.map((tick) => frames[tick]!.eyes)
      const mouth = run.map((tick) => frames[tick]!.mouth)
      expect(Math.min(...eyes)).toBeCloseTo(eyeOpenness)
      expect(Math.min(...eyes)).toBeGreaterThanOrEqual(0)
      expect(Math.max(...mouth)).toBe(1)
    }
  })

  test("keeps widening the mouth through the hold", () => {
    const from = ticks(fadeInMs)
    for (const run of yawns) {
      const hold = run
        .slice(from, from + ticks(holdMs))
        .map((tick) => frames[tick]!.mouth)
      expect(hold[0]).toBeCloseTo(mouthOpenness, 2)
      hold
        .slice(1)
        .forEach((mouth, i) => expect(mouth).toBeGreaterThan(hold[i]!))
    }
  })

  test("draws its wait anew after every yawn, within bounds", () => {
    const waits = yawns
      .slice(1)
      .map((run, i) => run[0]! - yawns[i]!.at(-1)! - 1)
    expect(new Set(waits).size).toBeGreaterThan(10)
    for (const wait of waits) {
      expect(wait).toBeGreaterThanOrEqual(ticks(yawnDefaults.minIntervalMs))
      expect(wait).toBeLessThanOrEqual(ticks(yawnDefaults.maxIntervalMs) + 1)
    }
  })
})
