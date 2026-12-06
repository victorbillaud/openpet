import * as official from "@openpet/behaviors"
import {
  blink,
  blinkDefaults,
  breathing,
  gaze,
  gazeDefaults,
  sigh,
  sighDefaults,
  yawn,
} from "@openpet/behaviors"
import type { ChannelMeta, Frame } from "@openpet/contract"
import {
  createState,
  faceProfile,
  msToTicks,
  step,
  type Behavior,
  type Creature,
} from "@openpet/core"
import { record } from "@openpet/testing"
import { describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import { fixtureNames, loadFixture, replay } from "../replay/replay.ts"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
const neutral = { pleasantness: 0, energy: 0 }
const sighLength = ticks(sighDefaults.riseMs) + ticks(sighDefaults.fallMs)
const longestBlinkGap = ticks(blinkDefaults.maxIntervalMs)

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

function longestStill(values: readonly (number | string)[]) {
  let longest = 0
  let current = 0
  values.forEach((value, i) => {
    current = value === values[i - 1] ? current + 1 : 0
    longest = Math.max(longest, current)
  })
  return longest
}

/** Ticks a reaction cued on tick 0 adds to the breath, alone. */
function playLength(behavior: Behavior): number {
  let state = behavior.init(1, tickHz)
  let last = -1
  for (let tick = 0; tick < 10 * tickHz; tick++) {
    const next = behavior.step(state, {
      tickHz,
      holding: false,
      attention: { target: "user", x: 0, y: 0 },
      affect: neutral,
      ...(tick === 0 ? { cue: { size: 1 } } : {}),
    })
    if (next.values["face.breath"] !== 0) last = tick
    state = next.state
  }
  return last + 1
}

/** The most ticks in a row each writer adds to the breath. */
const longestAdded: Readonly<Record<string, number>> = {
  sigh: sighLength - 1,
  ...Object.fromEntries(
    demo.behaviors.flatMap((behavior) =>
      behavior.reaction ? [[behavior.name, playLength(behavior)]] : []
    )
  ),
}

const traceOf = (name: string, channel = "face.breath") =>
  `body.${channel.slice("face.".length)}.${name}`

/**
 * Also writes its breath and its mouth curve to channels of its own, so each
 * writer reads apart.
 */
function traced(behavior: Behavior): Behavior {
  const own = ["face.breath", "face.mouthCurve"].filter((channel) =>
    Object.hasOwn(behavior.channels, channel)
  )
  if (own.length === 0) return behavior
  const traces = <T>(map: (channel: string) => T) =>
    Object.fromEntries(
      own.map((channel) => [traceOf(behavior.name, channel), map(channel)])
    )
  return {
    ...behavior,
    channels: {
      ...behavior.channels,
      ...traces((): ChannelMeta => ({
        range: [-2, 2],
        blend: "add",
        interpolation: "linear",
      })),
    },
    step(state, input) {
      const next = behavior.step(state, input)
      return {
        ...next,
        values: {
          ...next.values,
          ...traces((channel) => next.values[channel]!),
        },
      }
    },
  }
}

const breathWriters = (behaviors: readonly Behavior[]) =>
  behaviors.flatMap(({ name, channels }) =>
    name !== "breathing" && Object.hasOwn(channels, "face.breath") ? [name] : []
  )

/**
 * Breathing is never overridden: the mixed breath never falls below
 * breathing's own, and each other writer only adds to it, never for longer
 * than it lasts itself.
 */
function expectBreathingKept(
  frames: readonly Frame[],
  writers: readonly string[]
) {
  const channel = (name: string) => frames.map((frame) => frame.channels[name]!)
  const breathing = channel(traceOf("breathing"))
  const added = channel("face.breath").map(
    (value, tick) => value - breathing[tick]!
  )
  expect(lowest(added)).toBeGreaterThanOrEqual(0)
  for (const writer of writers) {
    const own = channel(traceOf(writer))
    expect(lowest(own), writer).toBeGreaterThanOrEqual(0)
    for (const run of runsWhere(own, (value) => value !== 0)) {
      expect(run.length, writer).toBeLessThanOrEqual(longestAdded[writer]!)
    }
  }
}

function expectBlinking(eyes: readonly number[]) {
  const shut = eyes.flatMap((value, tick) => (value === 0 ? [tick] : []))
  const gaps = [shut[0]!, ...shut.slice(1).map((t, i) => t - shut[i]!)]
  gaps.push(eyes.length - shut.at(-1)!)
  for (const gap of gaps) expect(gap).toBeLessThanOrEqual(longestBlinkGap)
}

const creature = {
  behaviors: [
    breathing(),
    blink({ gazeShiftThreshold: 0.73 }),
    gaze(),
    sigh(),
    yawn(),
  ].map(traced),
}

describe.each([
  ["at rest, seed 1", 1, 0, 3600],
  ["at rest, seed 2", 2, 0, 3600],
  ["at rest, seed 3", 3, 0, 3600],
  ["at energy -1, seed 1", 1, -1, 1200],
  ["at energy 1, seed 1", 1, 1, 1200],
])("the whole creature %s", (_, seed, energy, seconds) => {
  const character = {
    baseline: { pleasantness: 0, energy },
    expressiveness: 1,
  }
  const { frames } = record(
    { behaviors: creature.behaviors, character },
    { seed, seconds, tickHz }
  )
  const channel = (name: string) => frames.map((frame) => frame.channels[name]!)
  const breath = channel("face.breath")
  const sighs = runsWhere(channel(traceOf("sigh")), (value) => value !== 0)
  const yawns = runsWhere(channel("face.mouthOpenness"), (value) => value > 0)
  const breathAlone = channel(traceOf("breathing"))
  const added = breath.map((value, tick) => value - breathAlone[tick]!)

  test("breathing is never overridden: only a sigh adds to it, never for longer than a sigh", () => {
    expectBreathingKept(frames, ["sigh"])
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

  test("blinking never stops: the eyes shut fully within every longest interval", () => {
    expectBlinking(channel("face.eyeOpenness"))
  })

  test("the gaze never holds still longer than the longest dart interval and a shift", () => {
    const x = channel("face.gazeX")
    const y = channel("face.gazeY")
    expect(
      longestStill(x.map((value, tick) => `${value},${y[tick]}`))
    ).toBeLessThanOrEqual(
      ticks(gazeDefaults.maxDartIntervalMs) + ticks(gazeDefaults.shiftMs)
    )
  })

  test.runIf(seconds === 3600)("blinking goes on under a yawn", () => {
    const eyes = channel("face.eyeOpenness")
    const underYawn = yawns.flat().filter((tick) => eyes[tick] === 0)
    expect(underYawn.length).toBeGreaterThan(0)
  })
})

/** Plays every cue at the largest size selection gives. */
function loudest(behavior: Behavior): Behavior {
  if (!behavior.reaction) return behavior
  return {
    ...behavior,
    step: (state, input) =>
      behavior.step(
        state,
        input.cue ? { ...input, cue: { size: 1.5 } } : input
      ),
  }
}

const loud = {
  ...demo,
  behaviors: demo.behaviors.map((behavior) => traced(loudest(behavior))),
}
const replayed = Object.fromEntries(
  fixtureNames().map((name) => [
    name,
    replay(loud, loadFixture(name), 7).frames,
  ])
)

describe.each(fixtureNames())(
  "the demo creature replaying %s, every reaction at size 1.5",
  (name) => {
    const frames = replayed[name]!
    const channel = (channel: string) =>
      frames.map((frame) => frame.channels[channel]!)

    test("breathing is never overridden: each writer adds to it apart, never for longer than it lasts", () => {
      expectBreathingKept(frames, breathWriters(demo.behaviors))
    })

    test("the breath never holds still", () => {
      expect(longestStill(channel("face.breath"))).toBeLessThan(ticks(100))
    })

    test("blinking never stops, and no reaction counts as a blink", () => {
      expectBlinking(channel("face.eyeOpenness"))
    })

    test("the gaze never holds still longer than the longest dart interval and a shift", () => {
      const x = channel("face.gazeX")
      const y = channel("face.gazeY")
      expect(
        longestStill(x.map((value, tick) => `${value},${y[tick]}`))
      ).toBeLessThanOrEqual(
        ticks(gazeDefaults.maxDartIntervalMs) + ticks(gazeDefaults.shiftMs)
      )
    })
  }
)

test("a wince at size 1.5 never pushes the mouth into its clamp", () => {
  const wincing = Object.values(replayed).flatMap((frames) =>
    frames.filter(
      ({ channels }) => channels[traceOf("wince", "face.mouthCurve")] !== 0
    )
  )
  expect(wincing.length).toBeGreaterThan(0)
  const pushed = wincing.filter(
    ({ channels }) => channels["face.mouthCurve"] === -1
  )
  expect(pushed).toEqual([])
})

/** Cues `behavior` once, at `size`, on tick `at`. */
function cuedAt(
  behavior: Behavior,
  at: number,
  size: number
): Behavior<{ readonly tick: number; readonly inner: unknown }> {
  return {
    ...behavior,
    init: (seed, hz) => ({ tick: 0, inner: behavior.init(seed, hz) }),
    step({ tick, inner }, input) {
      const next = behavior.step(
        inner,
        tick === at ? { ...input, cue: { size } } : input
      )
      return {
        state: { tick: tick + 1, inner: next.state },
        values: next.values,
      }
    },
  }
}

const writesBreath = (behavior: Behavior) =>
  Object.hasOwn(behavior.channels, "face.breath")

const officialReactions = Object.values(official)
  .flatMap((value) =>
    typeof value === "function" ? [(value as () => Behavior)()] : []
  )
  .filter((behavior) => behavior.reaction)

/** Test only: once cued, a breath that swells to `peak` times the size and back. */
function swell(peak: number): Behavior<{
  readonly tick: number
  readonly size: number
} | null> {
  const length = ticks(900)
  return {
    name: "swell",
    channels: { "face.breath": faceProfile.channels["face.breath"] },
    reaction: { toward: { pleasantness: 1, energy: 0 } },
    init: () => null,
    step(state, { cue }) {
      const playing = state ?? (cue ? { tick: 0, size: cue.size } : null)
      if (!playing) return { state: null, values: { "face.breath": 0 } }
      const x = (playing.tick + 1) / length
      return {
        state:
          playing.tick + 1 < length
            ? { ...playing, tick: playing.tick + 1 }
            : null,
        values: { "face.breath": playing.size * peak * 4 * x * (1 - x) },
      }
    },
  }
}

/** The longest the breath holds still with `reaction`, at size 1.5, cued on any tick of a deep sigh. */
function stillestOverSigh(reaction: Behavior): number {
  const sighMs = sighDefaults.riseMs + sighDefaults.fallMs
  const intervalMs = sighMs + 1000
  const sighStart = ticks(intervalMs - sighMs)
  const length = ticks(intervalMs) + ticks(sighMs)
  let worst = 0
  for (const seed of [1, 2, 3, 4, 5]) {
    for (
      let at = sighStart - playLength(reaction);
      at < sighStart + sighLength;
      at++
    ) {
      const creature: Creature = {
        behaviors: [
          breathing(),
          sigh({
            minIntervalMs: intervalMs,
            maxIntervalMs: intervalMs,
            minDepth: 0.99,
          }),
          cuedAt(reaction, at, 1.5),
        ],
      }
      let state = createState(creature, { seed, tickHz })
      const breath: number[] = []
      for (let tick = 0; tick < length; tick++) {
        const next = step(creature, state, {
          events: [],
          intents: [],
          skippedTicks: 0,
        })
        breath.push(next.frame.channels["face.breath"]!)
        state = next.state
      }
      worst = Math.max(worst, longestStill(breath))
    }
  }
  return worst
}

test("the sigh sweep reads every official reaction", () => {
  expect(officialReactions.map(({ name }) => name)).toEqual(
    expect.arrayContaining(["wince", "relief", "brighten"])
  )
})

test.each([...officialReactions.filter(writesBreath), swell(0.04)])(
  "the breath never holds still when $name, at size 1.5, lands anywhere on a deep sigh",
  (reaction) => {
    expect(stillestOverSigh(reaction)).toBeLessThan(ticks(100))
  }
)

test("the sigh sweep catches a reaction whose breath pins the mix", () => {
  expect(stillestOverSigh(swell(0.5))).toBeGreaterThanOrEqual(ticks(100))
})
