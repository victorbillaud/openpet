import { msToTicks } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { sigh, sighDefaults } from "../src/index.ts"

const tickHz = 60
const sighLength =
  msToTicks(sighDefaults.riseMs, tickHz) +
  msToTicks(sighDefaults.fallMs, tickHz)

const neutral = { pleasantness: 0, energy: 0 }
const lowest = (values: number[]) => values.reduce((a, b) => Math.min(a, b))
const highest = (values: number[]) => values.reduce((a, b) => Math.max(a, b))

function run(seed: number, ticks: number) {
  const behavior = sigh()
  let state = behavior.init(seed, tickHz)
  const frames: { breath: number; eyes: number }[] = []
  for (let i = 0; i < ticks; i++) {
    const next = behavior.step(state, {
      tickHz,
      holding: false,
      babble: { speaking: false, syllables: [] },
      attention: { target: "user", x: 0, y: 0 },
      affect: neutral,
      breath: 0,
      eyeOpenness: 1,
      gaze: { x: 0, y: 0 },
    })
    frames.push({
      breath: next.values["face.breath"]!,
      eyes: next.values["face.eyeOpenness"]!,
    })
    state = next.state
  }
  return frames
}

function sighsIn(frames: { breath: number }[]) {
  const sighs: number[][] = []
  frames.forEach(({ breath }, tick) => {
    if (breath === 0) return
    const last = sighs.at(-1)
    if (last && last.at(-1) === tick - 1) last.push(tick)
    else sighs.push([tick])
  })
  return sighs
}

describe("sigh's bounds can be tuned, not switched off", () => {
  test.each([
    ["an instant rise", { riseMs: 0 }],
    ["an instant fall", { fallMs: 0 }],
    ["an interval shorter than a sigh", { minIntervalMs: 2000 }],
    ["a minimum above the maximum", { minIntervalMs: 100_000 }],
    ["no depth", { minDepth: 0 }],
    ["a depth that never varies", { minDepth: 1 }],
    ["no droop", { droop: 0 }],
    ["eyes shut by the droop", { droop: 1 }],
  ])("rejects %s", (_, options) => {
    expect(() => sigh(options)).toThrow()
  })

  test("accepts tuned bounds", () => {
    expect(() =>
      sigh({ minIntervalMs: 20_000, maxIntervalMs: 40_000 })
    ).not.toThrow()
  })
})

describe.each([1, 2, 3])("sighing over an hour, seed %i", (seed) => {
  const frames = run(seed, 3600 * tickHz)
  const sighs = sighsIn(frames)
  const sighing = new Set(sighs.flat())
  const idle = frames.filter((_, tick) => !sighing.has(tick))

  test("rests at breath 0 and open eyes between sighs", () => {
    expect(idle.every(({ breath, eyes }) => breath === 0 && eyes === 1)).toBe(
      true
    )
  })

  test("returns exactly to rest at the end of every sigh", () => {
    for (const ticks of sighs) {
      const after = frames[ticks.at(-1)! + 1]
      if (after) expect(after).toEqual({ breath: 0, eyes: 1 })
    }
  })

  test("stays within the ranges its options set", () => {
    const { minDepth, droop } = sighDefaults
    const breaths = frames.map(({ breath }) => breath)
    const eyes = frames.map(({ eyes }) => eyes)
    expect(lowest(breaths)).toBeGreaterThanOrEqual(0)
    expect(highest(breaths)).toBeLessThanOrEqual(1)
    expect(lowest(eyes)).toBeGreaterThanOrEqual(1 - droop)
    expect(highest(eyes)).toBeLessThanOrEqual(1)
    const depths = sighs.map((ticks) =>
      Math.max(...ticks.map((tick) => frames[tick]!.breath))
    )
    expect(Math.min(...depths)).toBeGreaterThanOrEqual(minDepth)
  })

  test("lasts its rise and fall, back at rest on the last tick", () => {
    for (const ticks of sighs) expect(ticks.length).toBe(sighLength - 1)
  })

  test("draws its interval and depth anew for every sigh", () => {
    const starts = sighs.map((ticks) => ticks[0]!)
    const intervals = starts.slice(1).map((start, i) => start - starts[i]!)
    const depths = sighs.map((ticks) =>
      Math.max(...ticks.map((tick) => frames[tick]!.breath))
    )
    expect(new Set(intervals).size).toBeGreaterThan(10)
    expect(new Set(depths).size).toBeGreaterThan(10)
    for (const interval of intervals) {
      expect(interval).toBeGreaterThanOrEqual(
        msToTicks(sighDefaults.minIntervalMs, tickHz)
      )
      expect(interval).toBeLessThanOrEqual(
        msToTicks(sighDefaults.maxIntervalMs, tickHz)
      )
    }
  })
})
