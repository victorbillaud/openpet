import { blink, blinkDefaults } from "@openpet/behaviors"
import { msToTicks } from "@openpet/core"
import { record } from "@openpet/testing"
import { describe, expect, test } from "vitest"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
const minInterval = ticks(blinkDefaults.minIntervalMs)
const maxInterval = ticks(blinkDefaults.maxIntervalMs)
const blinkLength = ticks(blinkDefaults.closeMs) + ticks(blinkDefaults.openMs)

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
  const eyes = record(
    { behaviors: [blink()] },
    { seed, seconds: 3600, tickHz }
  ).frames.map((frame) => frame.channels["body.eyeOpenness"]!)
  const blinks = blinksIn(eyes)
  const starts = blinks.map((b) => b.start)
  const intervals = starts.slice(1).map((start, i) => start - starts[i]!)

  test("stays within the channel's range", () => {
    expect(eyes.every((v) => v >= 0 && v <= 1)).toBe(true)
  })

  test("never stops: no stretch without a blink outlasts the longest interval", () => {
    expect(starts[0]).toBeLessThanOrEqual(maxInterval)
    expect(eyes.length - starts.at(-1)!).toBeLessThanOrEqual(maxInterval)
  })

  test("keeps every interval between blinks within its bounds", () => {
    expect(Math.min(...intervals)).toBeGreaterThanOrEqual(minInterval)
    expect(Math.max(...intervals)).toBeLessThanOrEqual(maxInterval)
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
    expect(new Set(intervals).size).toBeGreaterThan(10)
  })
})
