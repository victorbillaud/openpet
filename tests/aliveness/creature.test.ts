import {
  blink,
  blinkDefaults,
  breathing,
  sigh,
  sighDefaults,
  yawn,
  yawnDefaults,
} from "@openpet/behaviors"
import { msToTicks } from "@openpet/core"
import { record } from "@openpet/testing"
import { describe, expect, test } from "vitest"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
const creature = { behaviors: [breathing(), blink(), sigh(), yawn()] }
const sighLength = ticks(sighDefaults.riseMs) + ticks(sighDefaults.fallMs)
const yawnLength =
  ticks(yawnDefaults.fadeInMs) +
  ticks(yawnDefaults.holdMs) +
  ticks(yawnDefaults.fadeOutMs)
const longestBlinkGap = ticks(blinkDefaults.maxIntervalMs) + yawnLength

const lowest = (values: number[]) => values.reduce((a, b) => Math.min(a, b))

function runsWhere(values: readonly number[], hit: (value: number) => boolean) {
  const runs: number[][] = []
  values.forEach((value, i) => {
    if (!hit(value)) return
    if (i > 0 && hit(values[i - 1]!)) runs.at(-1)!.push(i)
    else runs.push([i])
  })
  return runs
}

function longestStill(values: readonly number[]) {
  let longest = 0
  let current = 0
  values.forEach((value, i) => {
    current = value === values[i - 1] ? current + 1 : 0
    longest = Math.max(longest, current)
  })
  return longest
}

describe.each([1, 2, 3])("the whole creature over an hour, seed %i", (seed) => {
  const hour = (behaviors: typeof creature.behaviors) =>
    record({ behaviors }, { seed, seconds: 3600, tickHz }).frames
  const frames = hour(creature.behaviors)
  const channel = (name: string) => frames.map((frame) => frame.channels[name]!)
  const breath = channel("body.breath")
  const eyes = channel("body.eyeOpenness")
  const breathAlone = hour([breathing()]).map(
    (frame) => frame.channels["body.breath"]!
  )
  const added = breath.map((value, tick) => value - breathAlone[tick]!)
  const sighs = runsWhere(added, (value) => value !== 0)
  const yawns = runsWhere(channel("body.mouthOpenness"), (value) => value > 0)

  test("breathing is never overridden: only a sigh changes it, and only by adding to it", () => {
    expect(lowest(added)).toBeGreaterThanOrEqual(0)
    for (const run of sighs) expect(run.length).toBeLessThan(sighLength)
  })

  test("breathing is never overridden: a yawn leaves it untouched", () => {
    for (const run of yawns) {
      expect(run.every((tick) => added[tick] === 0)).toBe(true)
    }
  })

  test("sighs and yawns happen", () => {
    expect(sighs.length).toBeGreaterThan(0)
    expect(yawns.length).toBeGreaterThan(0)
  })

  test("the breath never holds still", () => {
    expect(longestStill(breath)).toBeLessThan(ticks(100))
  })

  test("blinking never stops: the eyes shut fully within every longest interval plus a yawn", () => {
    const shut = eyes.flatMap((value, tick) => (value === 0 ? [tick] : []))
    const gaps = [shut[0]!, ...shut.slice(1).map((t, i) => t - shut[i]!)]
    gaps.push(eyes.length - shut.at(-1)!)
    for (const gap of gaps) expect(gap).toBeLessThanOrEqual(longestBlinkGap)
  })
})
