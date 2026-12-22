import { breathing, sigh, yawn } from "@openpet/behaviors"
import { breathingDefaults, msToTicks } from "@openpet/core"
import { record } from "@openpet/testing"
import { beforeAll, describe, expect, test } from "vitest"

const tickHz = 60
const {
  minPeriodMs,
  maxPeriodMs,
  inhaleShare,
  minDepth,
  shortestPeriodMs,
  longestPeriodMs,
} = breathingDefaults
const maxPeriod = msToTicks(maxPeriodMs, tickHz)
const shortestInhale = Math.round(msToTicks(minPeriodMs, tickHz) * inhaleShare)

const lowest = (values: number[]) => values.reduce((a, b) => Math.min(a, b))
const highest = (values: number[]) => values.reduce((a, b) => Math.max(a, b))

function peaksOf(values: number[]) {
  return values.flatMap((v, i) =>
    v > (values[i - 1] ?? Infinity) && v > (values[i + 1] ?? Infinity)
      ? [i]
      : []
  )
}

function longestStretchWithout(values: number[], hit: (v: number) => boolean) {
  let longest = 0
  let current = 0
  for (const value of values) {
    current = hit(value) ? 0 : current + 1
    longest = Math.max(longest, current)
  }
  return longest
}

describe.each([1, 2, 3])("breathing over an hour, seed %i", (seed) => {
  let breath: number[]
  let peaks: number[]
  let depths: number[]
  beforeAll(() => {
    breath = record(
      { behaviors: [breathing()] },
      { seed, seconds: 3600, tickHz }
    ).frames.map((frame) => frame.channels["face.breath"]!)
    peaks = peaksOf(breath)
    depths = peaks.map((i) => breath[i]!)
  })

  test("stays within the channel's range", () => {
    expect(lowest(breath)).toBeGreaterThanOrEqual(0)
    expect(highest(breath)).toBeLessThanOrEqual(1)
  })

  test("never goes flat: every breath fills at least to its minimum depth and empties", () => {
    expect(longestStretchWithout(breath, (v) => v >= minDepth)).toBeLessThan(
      maxPeriod
    )
    expect(longestStretchWithout(breath, (v) => v <= 0.05)).toBeLessThan(
      maxPeriod
    )
  })

  test("moves smoothly, without jumps", () => {
    const steepestSmoothstep = 1.5
    const largestStep = highest(
      breath.slice(1).map((v, i) => Math.abs(v - breath[i]!))
    )
    expect(largestStep).toBeLessThanOrEqual(steepestSmoothstep / shortestInhale)
  })

  test("eases into every turn instead of bouncing off it", () => {
    const step = (i: number) => Math.abs(breath[i]! - breath[i - 1]!)
    const largestStep = highest(breath.slice(1).map((_, i) => step(i + 1)))
    breath.forEach((v, i) => {
      if (i > 0 && (v === 0 || peaks.includes(i))) {
        expect(step(i)).toBeLessThan(largestStep / 10)
      }
    })
  })

  test("varies its depth from breath to breath, within bounds", () => {
    expect(lowest(depths)).toBeGreaterThanOrEqual(minDepth)
    expect(highest(depths)).toBeLessThanOrEqual(1)
    expect(new Set(depths).size).toBeGreaterThan(10)
    expect(highest(depths) - lowest(depths)).toBeGreaterThanOrEqual(
      (1 - minDepth) / 2
    )
  })

  test("varies its period from breath to breath", () => {
    const periods = new Set(peaks.slice(1).map((p, i) => p - peaks[i]!))
    expect(periods.size).toBeGreaterThan(10)
  })
})

test("a sigh and a yawn move the face, never reflex.breath or reflex.blink", () => {
  const options = { seed: 7, seconds: 140, tickHz }
  const { frames } = record(
    { behaviors: [breathing(), sigh(), yawn()] },
    options
  )
  const bare = record({ behaviors: [] }, options).frames
  const face = frames.map(({ channels }) => channels["face.breath"]!)
  expect(highest(face)).toBeGreaterThan(1)
  expect(
    highest(frames.map(({ channels }) => channels["face.mouthOpenness"]!))
  ).toBeGreaterThan(0)
  for (const line of ["reflex.breath", "reflex.blink"]) {
    const values = bare.map(({ channels }) => channels[line]!)
    expect(highest(values)).toBeGreaterThan(0)
    expect(frames.map(({ channels }) => channels[line])).toEqual(values)
  }
})

describe.each([-1, 1])("breathing at energy %d, seed 1", (energy) => {
  let breath: number[]
  beforeAll(() => {
    breath = record(
      {
        behaviors: [breathing()],
        character: { baseline: { pleasantness: 0, energy }, expressiveness: 1 },
      },
      { seed: 1, seconds: 600, tickHz }
    ).frames.map((frame) => frame.channels["face.breath"]!)
  })
  const longest = msToTicks(longestPeriodMs, tickHz)
  const shortest = msToTicks(shortestPeriodMs, tickHz)

  test("never goes flat: every breath fills at least to its minimum depth and empties", () => {
    expect(longestStretchWithout(breath, (v) => v >= minDepth)).toBeLessThan(
      longest
    )
    expect(longestStretchWithout(breath, (v) => v <= 0.05)).toBeLessThan(
      longest
    )
  })

  test("moves smoothly, without jumps", () => {
    const steepestSmoothstep = 1.5
    const largestStep = highest(
      breath.slice(1).map((v, i) => Math.abs(v - breath[i]!))
    )
    expect(largestStep).toBeLessThanOrEqual(
      steepestSmoothstep / Math.round(shortest * inhaleShare)
    )
  })

  test("stays within the channel's range", () => {
    expect(lowest(breath)).toBeGreaterThanOrEqual(0)
    expect(highest(breath)).toBeLessThanOrEqual(1)
  })

  test("varies its period from breath to breath, within the bounds", () => {
    const peaks = peaksOf(breath)
    const periods = peaks.slice(1).map((p, i) => p - peaks[i]!)
    expect(new Set(periods).size).toBeGreaterThan(10)
    expect(lowest(periods)).toBeGreaterThanOrEqual(shortest)
    expect(highest(periods)).toBeLessThanOrEqual(longest)
  })
})
