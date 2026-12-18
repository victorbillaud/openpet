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
  clipDefaults,
  createState,
  msToTicks,
  step,
  type Behavior,
  type Clip,
  type Creature,
  type EngineState,
} from "@openpet/core"
import { record } from "@openpet/testing"
import { beforeAll, describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import { longestShiftMs } from "../attention/anti-patterns.ts"
import {
  fixtureNames,
  loadFixture,
  perFixture,
  stepInputsOf,
  type Fixture,
} from "../replay/replay.ts"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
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

/** The most ticks in a row each writer adds to the breath. */
const longestAdded: Readonly<Record<string, number>> = { sigh: sighLength - 1 }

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
  let frames: readonly Frame[]
  const channel = (name: string) => frames.map((frame) => frame.channels[name]!)
  let breath: number[]
  let sighs: number[][]
  let yawns: number[][]
  let added: number[]
  beforeAll(() => {
    frames = record(
      { behaviors: creature.behaviors, character },
      { seed, seconds, tickHz }
    ).frames
    breath = channel("face.breath")
    sighs = runsWhere(channel(traceOf("sigh")), (value) => value !== 0)
    yawns = runsWhere(channel("face.mouthOpenness"), (value) => value > 0)
    const breathAlone = channel(traceOf("breathing"))
    added = breath.map((value, tick) => value - breathAlone[tick]!)
  })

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
      ticks(gazeDefaults.maxDartIntervalMs) + ticks(longestShiftMs)
    )
  })

  test.runIf(seconds === 3600)("blinking goes on under a yawn", () => {
    const eyes = channel("face.eyeOpenness")
    const underYawn = yawns.flat().filter((tick) => eyes[tick] === 0)
    expect(underYawn.length).toBeGreaterThan(0)
  })
})

const largestSize = clipDefaults.sizeBounds[1]
const largestFactor = clipDefaults.factorBounds[1]

/** `state` with `clip` cued at the largest size and at `factor`, to play from the next tick. */
const cue = (
  state: EngineState,
  clip: string,
  factor: number
): EngineState => ({
  ...state,
  player: {
    ...state.player,
    play: { clip, size: largestSize, factor, tick: 0 },
  },
})

/**
 * Replays `fixture` with every play at the largest size and at `factor`, and
 * reads which clip, if any, the player held as each frame was stepped.
 */
function loudly(
  creature: Creature,
  fixture: Fixture,
  factor: number = largestFactor
) {
  let state = createState(creature, { seed: 7, tickHz })
  const frames: Frame[] = []
  const clips: (string | undefined)[] = []
  for (const input of stepInputsOf(creature, fixture, tickHz)) {
    clips.push(state.player.play?.clip)
    const next = step(creature, state, input)
    frames.push(next.frame)
    const { play } = next.state.player
    state = play?.tick === 0 ? cue(next.state, play.clip, factor) : next.state
  }
  return { frames, clips }
}

const loud = { ...demo, behaviors: demo.behaviors.map(traced) }
const replayedOf = perFixture((name) => loudly(loud, loadFixture(name)).frames)

describe.each(fixtureNames())(
  "the demo creature replaying %s, every reaction at the largest size and factor",
  (name) => {
    let frames: readonly Frame[]
    beforeAll(() => {
      frames = replayedOf(name)
    })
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
        ticks(gazeDefaults.maxDartIntervalMs) + ticks(longestShiftMs)
      )
    })
  }
)

test("a wince at the largest size and factor never pushes the mouth into its clamp", () => {
  const wincing = fixtureNames().flatMap((name) => {
    const { frames, clips } = loudly(loud, loadFixture(name))
    return frames.filter((_, tick) => clips[tick] === "wince")
  })
  expect(wincing.length).toBeGreaterThan(0)
  const pushed = wincing.filter(
    ({ channels }) => channels["face.mouthCurve"] === -1
  )
  expect(pushed).toEqual([])
})

const writesBreath = ([, clip]: readonly [string, Clip]) =>
  Object.hasOwn(clip.keys, "face.breath")

/** Test only: a breath that swells to `peak` times the size and back. */
const swell = (peak: number): Clip => ({
  toward: { pleasantness: 1, energy: 0 },
  keys: {
    "face.breath": [
      [450, peak],
      [900, 0],
    ],
  },
})

/** The longest the breath holds still with `clip`, at the largest size and factor, cued on any tick of a deep sigh. */
function stillestOverSigh(clip: Clip): number {
  const sighMs = sighDefaults.riseMs + sighDefaults.fallMs
  const intervalMs = sighMs + 1000
  const sighStart = ticks(intervalMs - sighMs)
  const length = ticks(intervalMs) + ticks(sighMs)
  const playLength = Math.max(
    ...Object.values(clip.keys).map((keys) => ticks(keys.at(-1)![0]))
  )
  const creature: Creature = {
    behaviors: [
      breathing(),
      sigh({
        minIntervalMs: intervalMs,
        maxIntervalMs: intervalMs,
        minDepth: 0.99,
      }),
    ],
    clips: { clip },
  }
  let worst = 0
  for (const seed of [1, 2, 3, 4, 5]) {
    for (let at = sighStart - playLength; at < sighStart + sighLength; at++) {
      let state = createState(creature, { seed, tickHz })
      const breath: number[] = []
      for (let tick = 0; tick < length; tick++) {
        const next = step(
          creature,
          tick === at ? cue(state, "clip", largestFactor) : state
        )
        breath.push(next.frame.channels["face.breath"]!)
        state = next.state
      }
      worst = Math.max(worst, longestStill(breath))
    }
  }
  return worst
}

test.each([
  ...Object.entries(demo.clips!).filter(writesBreath),
  ["swell", swell(0.04)] as const,
])(
  "the breath never holds still when %s, at the largest size and factor, lands anywhere on a deep sigh",
  (_, clip) => {
    expect(stillestOverSigh(clip)).toBeLessThan(ticks(100))
  }
)

test("the sigh sweep catches a clip whose breath pins the mix", () => {
  expect(stillestOverSigh(swell(0.5))).toBeGreaterThanOrEqual(ticks(100))
})

test("over every replay fixture, the demo creature blinks less often in a working turn than idle", () => {
  const minutes = { idle: 0, turn: 0 }
  const blinks = { idle: 0, turn: 0 }
  for (const name of fixtureNames()) {
    let state = createState(demo, { seed: 7, tickHz })
    let eyes = 1
    for (const input of stepInputsOf(demo, loadFixture(name), tickHz)) {
      const next = step(demo, state, input)
      const { turns, approvals } = next.state.work
      const open = next.frame.channels["face.eyeOpenness"]!
      if (approvals.length === 0) {
        const context = turns.length > 0 ? "turn" : "idle"
        minutes[context] += 1 / (60 * tickHz)
        // Only a blink closes the eyes fully: clips stop at the floor and a
        // yawn short of it.
        if (open === 0 && eyes !== 0) blinks[context]++
      }
      eyes = open
      state = next.state
    }
  }
  const perMinute = {
    idle: blinks.idle / minutes.idle,
    turn: blinks.turn / minutes.turn,
  }
  console.log(
    `Blinks a minute: ${perMinute.turn.toFixed(1)} in a working turn, ${perMinute.idle.toFixed(1)} idle.`
  )
  expect(perMinute.turn).toBeLessThan(perMinute.idle)
}, 120_000)
