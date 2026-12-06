import { blink, blinkDefaults, breathing } from "@openpet/behaviors"
import { msToTicks } from "@openpet/core"
import { record } from "@openpet/testing"
import { beforeAll, describe, expect, test } from "vitest"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
const { doubleChance } = blinkDefaults
const minInterval = ticks(blinkDefaults.minIntervalMs)
const maxInterval = ticks(blinkDefaults.maxIntervalMs)
const minGap = ticks(blinkDefaults.doubleGapMinMs)
const maxGap = ticks(blinkDefaults.doubleGapMaxMs)
const blinkLength = ticks(blinkDefaults.closeMs) + ticks(blinkDefaults.openMs)
const isDoubleGap = (interval: number) => interval <= maxGap

function blinksIn(eyes: number[]) {
  const blinks: { start: number; values: number[] }[] = []
  eyes.forEach((value, tick) => {
    if (value === 1) return
    const last = blinks.at(-1)
    if (last && last.start + last.values.length === tick) {
      last.values.push(value)
    } else {
      blinks.push({ start: tick, values: [value] })
    }
  })
  return blinks
}

describe.each([1, 2, 3])("blinking over an hour, seed %i", (seed) => {
  let eyes: number[]
  let blinks: ReturnType<typeof blinksIn>
  let starts: number[]
  let intervals: number[]
  let ordinary: number[]
  beforeAll(() => {
    eyes = record(
      { behaviors: [blink()] },
      { seed, seconds: 3600, tickHz }
    ).frames.map((frame) => frame.channels["face.eyeOpenness"]!)
    blinks = blinksIn(eyes)
    starts = blinks.map((b) => b.start)
    intervals = starts.slice(1).map((start, i) => start - starts[i]!)
    ordinary = intervals.filter((interval) => !isDoubleGap(interval))
  })

  test("stays within the channel's range", () => {
    expect(eyes.every((v) => v >= 0 && v <= 1)).toBe(true)
  })

  test("never stops: no stretch without a blink outlasts the longest interval", () => {
    expect(starts[0]).toBeLessThanOrEqual(maxInterval)
    expect(eyes.length - starts.at(-1)!).toBeLessThanOrEqual(maxInterval)
  })

  test("keeps every interval between blinks within its bounds", () => {
    for (const interval of intervals) {
      const [min, max] = isDoubleGap(interval)
        ? [minGap, maxGap]
        : [minInterval, maxInterval]
      expect(interval).toBeGreaterThanOrEqual(min)
      expect(interval).toBeLessThanOrEqual(max)
    }
  })

  test("spaces blinks unevenly: short intervals are likelier than long ones", () => {
    const half = (minInterval + maxInterval) / 2
    const short = ordinary.filter((interval) => interval < half)
    expect(short.length / ordinary.length).toBeGreaterThan(0.65)
  })

  test("spreads intervals over the whole range", () => {
    const quarter = (maxInterval - minInterval) / 4
    for (let q = 0; q < 4; q++) {
      const from = minInterval + q * quarter
      const inQuarter = ordinary.filter(
        (interval) => interval >= from && interval <= from + quarter
      )
      expect(inQuarter.length / ordinary.length).toBeGreaterThan(0.03)
    }
  })

  test("blinks twice in a row at the configured rate", () => {
    const doubles = intervals.filter(isDoubleGap).length
    const chances = blinks.length - doubles
    const threeSigma =
      3 * Math.sqrt((doubleChance * (1 - doubleChance)) / chances)
    expect(Math.abs(doubles / chances - doubleChance)).toBeLessThanOrEqual(
      threeSigma
    )
  })

  test("never blinks three times in a row", () => {
    const triples = intervals.filter(
      (interval, i) =>
        isDoubleGap(interval) && isDoubleGap(intervals[i + 1] ?? Infinity)
    )
    expect(triples).toEqual([])
  })

  test("closes the eyes fully and reopens them within the blink's length", () => {
    for (const { values } of blinks) {
      const lastOpenToNextOpen = values.length + 1
      expect(lastOpenToNextOpen).toBe(blinkLength)
      expect(Math.min(...values)).toBe(0)
    }
  })

  test("eases in and out instead of snapping shut and open", () => {
    const between = (v: number) => v > 0.1 && v < 0.9
    for (const { values } of blinks) {
      const closed = values.indexOf(0)
      expect(values.slice(0, closed).some(between)).toBe(true)
      expect(values.slice(closed).some(between)).toBe(true)
    }
  })

  test("is irregular", () => {
    expect(new Set(ordinary).size).toBeGreaterThan(10)
    expect(new Set(intervals.filter(isDoubleGap)).size).toBeGreaterThan(1)
  })
})

describe.each([1, 2, 3])("blinking while breathing, seed %i", (seed) => {
  let breathStarts: number[]
  let ordinaryStarts: number[]
  beforeAll(() => {
    const { frames } = record(
      { behaviors: [breathing(), blink()] },
      { seed, seconds: 3600, tickHz }
    )
    breathStarts = frames.flatMap((frame, tick) =>
      frame.channels["face.breath"] === 0 ? [tick] : []
    )
    const blinks = blinksIn(
      frames.map((frame) => frame.channels["face.eyeOpenness"]!)
    )
    ordinaryStarts = blinks
      .filter((b, i) => i === 0 || b.start - blinks[i - 1]!.start > maxGap)
      .map((b) => b.start)
  })

  function breathPhase(tick: number) {
    const next = breathStarts.findIndex((start) => start > tick)
    if (next < 1) return undefined
    const from = breathStarts[next - 1]!
    return (tick - from) / (breathStarts[next]! - from)
  }

  test("doesn't lock onto the breath: blinks land on the same point of it no more often than chance", () => {
    const phases = ordinaryStarts.flatMap((tick) => breathPhase(tick) ?? [])
    const apart = (a: number, b: number) => {
      const d = Math.abs(a - b)
      return Math.min(d, 1 - d)
    }
    const near = phases
      .slice(1)
      .filter((phase, i) => apart(phase, phases[i]!) <= 0.1).length
    // Independent timing lands within ±0.1 of a cycle 20% of the time.
    expect(near / (phases.length - 1)).toBeLessThan(0.25)
  })
})
