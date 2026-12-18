import { createState, msToTicks, step, type Attention } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { blink, blinkDefaults, yawn, type BlinkOptions } from "../src/index.ts"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
const { closeMs, openMs, doubleGapMinMs } = blinkDefaults
/** The demo creature's threshold, which turns the cue on. */
const gazeShiftThreshold = 0.73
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
  for (let tick = 0; tick < total; tick++) {
    const next = behavior.step(state, {
      tickHz,
      holding: false,
      babble: { speaking: false, syllables: [] },
      affect: neutral,
      attention: spotAt(tick),
    })
    eyes.push(next.values["face.eyeOpenness"]!)
    state = next.state
  }
  return { eyes }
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
  drive((at) => (at < tick ? from : to), 3600, { gazeShiftThreshold })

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
    expect(
      drive(() => spot(0.9, 0.3), 3600, { gazeShiftThreshold }).eyes
    ).toEqual(still.eyes)
  })

  test("cues nothing from a bare blink(), whose cue is off", () => {
    const crossing = drive(
      (at) => (Math.floor(at / 300) % 2 === 0 ? spot(-0.9, 0) : spot(0.9, 0)),
      3600
    )
    expect(crossing.eyes).toEqual(still.eyes)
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

/** Blink starts with attention crossing from one side to the other on each tick in `cues`. */
const cuedStarts = (seed: number, cues: readonly number[]) =>
  blinkStarts(
    drive(
      (at) =>
        cues.filter((cue) => cue <= at).length % 2 === 0
          ? spot(-0.9, 0)
          : spot(0.9, 0),
      3600,
      { gazeShiftThreshold },
      seed
    ).eyes
  )

const maxInterval = ticks(blinkDefaults.maxIntervalMs)
const isDouble = (gap: number) => gap < ticks(blinkDefaults.minIntervalMs)

/** The first seed whose uncued starts pass `fits`, with a cue at `calm` after its first blink. */
function seedWhere(fits: (starts: readonly number[], calm: number) => boolean) {
  for (let seed = 1; seed < 500; seed++) {
    const starts = blinkStarts(drive(() => ahead, 3600, {}, seed).eyes)
    const calm = starts[0]! + blinkLength + rested + 5
    if (
      starts.length > 6 &&
      calm < starts[1]! - blinkLength &&
      fits(starts, calm)
    ) {
      return { seed, starts, calm }
    }
  }
  throw new Error("No seed fits.")
}

describe("a cued blink replaces the pending blink", () => {
  test("every later uncued blink stays at its tick", () => {
    const { seed, starts, calm } = seedWhere(
      ([, pending, next], calm) =>
        !isDouble(next! - pending!) && next! - calm <= maxInterval
    )
    expect(cuedStarts(seed, [calm])).toEqual([
      starts[0],
      calm,
      ...starts.slice(2),
    ])
  })

  test("the next blink comes no later than the longest interval after the cued one", () => {
    const { seed, starts, calm } = seedWhere(
      ([, pending, next], calm) =>
        !isDouble(next! - pending!) && next! - calm > maxInterval
    )
    const cued = cuedStarts(seed, [calm])
    expect(cued.slice(0, 3)).toEqual([starts[0], calm, calm + maxInterval])
  })

  test("a double after it keeps its drawn gap, and the interval after the double carries the debt", () => {
    const { seed, starts, calm } = seedWhere(
      ([, pending, second, next], calm) =>
        isDouble(second! - pending!) &&
        next! - (calm + second! - pending!) <= maxInterval
    )
    const gap = starts[2]! - starts[1]!
    expect(cuedStarts(seed, [calm])).toEqual([
      starts[0],
      calm,
      calm + gap,
      ...starts.slice(3),
    ])
  })

  test("a second cue replaces the debt of the first, never adds to it", () => {
    const againOf = (starts: readonly number[]) => starts[2]! - blinkLength - 5
    const { seed, starts, calm } = seedWhere(
      ([, pending, next, after], calm) => {
        const again = againOf([0, pending!, next!])
        return (
          !isDouble(next! - pending!) &&
          !isDouble(after! - next!) &&
          next! - calm <= maxInterval &&
          again >= calm + blinkLength + rested &&
          after! - again <= maxInterval
        )
      }
    )
    const again = againOf(starts)
    expect(cuedStarts(seed, [calm, again])).toEqual([
      starts[0],
      calm,
      again,
      ...starts.slice(3),
    ])
  })

  test("a cue inside a double's gap adds to the debt the gap carries, so later blinks keep their ticks", () => {
    // The cued blink ends at calm + blinkLength, and the double's gap starts
    // there, carrying the first cue's debt. Its second blink can be cued once
    // the eyes have rested.
    const again = (calm: number) => calm + blinkLength + rested
    const { seed, starts, calm } = seedWhere(
      ([, pending, second, next], calm) =>
        isDouble(second! - pending!) &&
        second! - pending! > blinkLength + rested &&
        next! - again(calm) <= maxInterval
    )
    expect(cuedStarts(seed, [calm, again(calm)]).slice(0, 6)).toEqual([
      starts[0],
      calm,
      again(calm),
      ...starts.slice(3, 6),
    ])
  })

  test("over half an hour of attention through the engine, blinks only come earlier, and no gap passes the longest interval", () => {
    type Seen = {
      readonly tick: number
      readonly interval: number
      readonly debt?: number
    }
    const run = (threshold: number) => {
      const creature = { behaviors: [blink({ gazeShiftThreshold: threshold })] }
      let state = createState(creature, { seed: 1, tickHz })
      const eyes: number[] = []
      let capped = 0
      for (let tick = 0; tick < 30 * 60 * tickHz; tick++) {
        const before = state.behaviors["blink"] as Seen
        const next = step(creature, state)
        const after = next.state.behaviors["blink"] as Seen
        if (
          before.debt !== undefined &&
          after.tick === 0 &&
          after.debt === undefined &&
          after.interval === maxInterval
        ) {
          capped++
        }
        eyes.push(next.frame.channels["face.eyeOpenness"]!)
        state = next.state
      }
      return { starts: blinkStarts(eyes), capped }
    }
    const cued = run(gazeShiftThreshold)
    const uncued = run(Infinity)
    expect(uncued.capped).toBe(0)
    expect(cued.capped).toBeGreaterThan(0)
    // Without a cap, a cued blink's debt keeps every later blink on its
    // uncued tick, so each blink is at or before its uncued counterpart.
    for (const [i, start] of uncued.starts.entries()) {
      if (i < cued.starts.length)
        expect(cued.starts[i]).toBeLessThanOrEqual(start)
    }
    expect(cued.starts.length).toBeGreaterThanOrEqual(uncued.starts.length)
    expect(cued.starts.length).toBeLessThanOrEqual(
      uncued.starts.length + cued.capped
    )
    const gaps = cued.starts.slice(1).map((start, i) => start - cued.starts[i]!)
    expect(Math.max(...gaps)).toBeLessThanOrEqual(maxInterval)
  })
})

describe("under focus, with attention on the work", () => {
  const onWork: Attention = { target: "work", x: 0.9, y: 0 }
  const restedFocused = ticks(blinkDefaults.minIntervalMs - closeMs - openMs)

  test("blinks less often than with attention elsewhere", () => {
    const count = (target: Attention["target"]) =>
      blinkStarts(drive(() => ({ target, x: 0, y: 0 }), 30 * 60 * tickHz).eyes)
        .length
    expect(count("work")).toBeLessThan(0.8 * count("user"))
  })

  test("a gaze shift cues a blink only once the eyes have rested the shortest interval", () => {
    const { seed, starts } = seedWhere(
      ([start, pending]) => pending! - start! > blinkLength + restedFocused + 5
    )
    /** The eyes with attention moving from `from` to the work on `tick`. */
    const focusing = (from: Attention, tick: number) =>
      drive(
        (at) => (at < tick ? from : onWork),
        3600,
        { gazeShiftThreshold },
        seed
      ).eyes
    const early = starts[0]! + blinkLength + rested + 1
    expect(focusing(spot(-0.9, 0), early)).toEqual(
      focusing(spot(0.6, 0), early)
    )
    const ready = starts[0]! + blinkLength + restedFocused
    expect(focusing(spot(-0.9, 0), ready)[ready]).toBeLessThan(1)
  })
})
