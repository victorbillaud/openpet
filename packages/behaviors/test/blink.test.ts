import { createState, msToTicks, step, type Attention } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { blink, blinkDefaults, yawn, type BlinkOptions } from "../src/index.ts"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
const { closeMs, openMs, doubleGapMinMs, gazeShiftThreshold } = blinkDefaults
const blinkLength = ticks(closeMs) + ticks(openMs)
const rested = ticks(doubleGapMinMs - closeMs - openMs)
const neutral = { pleasantness: 0, energy: 0 }
const spot = (x: number, y: number): Attention => ({ target: "away", x, y })
const ahead = spot(0, 0)

/** Steps blink alone, with the attention `spotAt` gives for each tick. */
function drive(
  spotAt: (tick: number) => Attention,
  total: number,
  options: Partial<BlinkOptions> = {},
  seed = 1
) {
  const behavior = blink(options)
  let state = behavior.init(seed, tickHz)
  const eyes: number[] = []
  const seeds: number[] = []
  for (let tick = 0; tick < total; tick++) {
    const next = behavior.step(state, {
      tickHz,
      holding: false,
      affect: neutral,
      attention: spotAt(tick),
    })
    eyes.push(next.values["face.eyeOpenness"]!)
    state = next.state
    seeds.push(state.seed)
  }
  return { eyes, seeds }
}

const blinkStarts = (eyes: readonly number[]) =>
  eyes.flatMap((value, tick) =>
    value < 1 && (tick === 0 || eyes[tick - 1] === 1) ? [tick] : []
  )

const still = drive(() => ahead, 3600)
const [first, second] = blinkStarts(still.eyes) as [number, number]
/** Open and rested, well before the second spontaneous blink. */
const calm = first + blinkLength + rested + 5

/** The timeline with attention moving from `from` to `to` on `tick`. */
const shifted = (from: Attention, to: Attention, tick: number) =>
  drive((at) => (at < tick ? from : to), 3600)

describe("blink's bounds can be tuned, not switched off", () => {
  test.each([
    ["a zero interval", { minIntervalMs: 0 }],
    ["a minimum above the maximum", { minIntervalMs: 7000 }],
    ["an instant close", { closeMs: 0 }],
    ["an instant open", { openMs: 0 }],
    ["an interval shorter than a blink", { minIntervalMs: 100 }],
    ["no double blinks", { doubleChance: 0 }],
    ["a gaze shift threshold of zero", { gazeShiftThreshold: 0 }],
    ["only double blinks", { doubleChance: 1 }],
    ["a double blink gap no longer than a blink", { doubleGapMinMs: 150 }],
    ["a double blink gap as long as an interval", { doubleGapMaxMs: 2000 }],
    [
      "a double blink gap minimum above its maximum",
      { doubleGapMinMs: 400, doubleGapMaxMs: 300 },
    ],
  ])("rejects %s", (_, options) => {
    expect(() => blink(options)).toThrow()
  })

  test("accepts tuned bounds", () => {
    expect(() =>
      blink({ minIntervalMs: 1000, maxIntervalMs: 9000 })
    ).not.toThrow()
  })
})

describe("a large gaze shift", () => {
  test.each([
    ["from one side to the other", spot(-0.5, -0.5), spot(0.5, 0.1)],
    ["just past the threshold", ahead, spot(gazeShiftThreshold + 0.001, 0)],
  ])("%s starts a blink on the tick blink sees it", (_, from, to) => {
    expect(calm).toBeLessThan(second - blinkLength)
    const { eyes } = shifted(from, to, calm)
    expect(eyes.slice(0, calm)).toEqual(still.eyes.slice(0, calm))
    expect(eyes[calm]).toBeLessThan(1)
  })

  test.each([
    ["from the user to the work", ahead, spot(0.5, -0.5)],
    ["just under the threshold", ahead, spot(gazeShiftThreshold - 0.001, 0)],
  ])("%s starts none", (_, from, to) => {
    expect(shifted(from, to, calm).eyes).toEqual(still.eyes)
  })

  test("moves the pending blink forward: the timeline after it is the uncued one, shifted, and nothing extra is drawn", () => {
    const { eyes, seeds } = shifted(spot(-0.9, 0), spot(0.9, 0), calm)
    const by = second - calm
    expect(eyes.slice(calm, 3600 - by)).toEqual(still.eyes.slice(second))
    expect(seeds.slice(calm, 3600 - by)).toEqual(still.seeds.slice(second))
  })

  test("is dropped mid-blink", () => {
    expect(shifted(spot(-0.9, 0), spot(0.9, 0), first + 2).eyes).toEqual(
      still.eyes
    )
  })

  test("is dropped right after a blink, not deferred", () => {
    const soon = first + blinkLength + rested - 1
    expect(shifted(spot(-0.9, 0), spot(0.9, 0), soon).eyes).toEqual(still.eyes)
  })

  test("is honored once the eyes have rested since the last blink", () => {
    const ready = first + blinkLength + rested
    expect(
      shifted(spot(-0.9, 0), spot(0.9, 0), ready).eyes[ready]
    ).toBeLessThan(1)
  })

  test("on the first step cues nothing: it is only recorded", () => {
    expect(drive(() => spot(0.9, 0.3), 3600).eyes).toEqual(still.eyes)
  })

  test("cues nothing when the threshold is out of reach", () => {
    const far = drive(
      (at) => (at < calm ? spot(-0.9, 0) : spot(0.9, 0)),
      3600,
      { gazeShiftThreshold: Infinity }
    )
    expect(far.eyes).toEqual(still.eyes)
  })

  test("cues a blink under a yawn's claim too", () => {
    const run = (threshold: number) => {
      const creature = {
        behaviors: [blink({ gazeShiftThreshold: threshold }), yawn()],
      }
      let state = createState(creature, { seed: 1, tickHz })
      const frames: { eyes: number; claimed: boolean }[] = []
      for (let tick = 0; tick < 3600 * tickHz; tick++) {
        const claimed = Object.hasOwn(state.claims, "yawn")
        const next = step(creature, state)
        frames.push({ eyes: next.frame.channels["face.eyeOpenness"]!, claimed })
        state = next.state
      }
      return frames
    }
    const cued = run(gazeShiftThreshold)
    const uncued = run(Infinity)
    expect(
      cued.some(
        ({ eyes, claimed }, tick) =>
          claimed && eyes === 0 && uncued[tick]!.eyes > 0
      )
    ).toBe(true)
  })
})
