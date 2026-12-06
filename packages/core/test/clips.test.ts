import { describe, expect, test } from "vitest"
import {
  clipDefaults,
  createState,
  faceProfile,
  msToTicks,
  nextRandom,
  selectionDefaults,
  step,
  type Behavior,
  type Clip,
  type ClipKey,
  type Clips,
  type Creature,
  type EngineState,
  type StepInput,
} from "../src/index.ts"
import { streamSeed } from "../src/random.ts"

const tickHz = 60
const pleasant = { pleasantness: 1, energy: 0 }
const mouth = "face.mouthCurve"
const eyes = "face.eyeOpenness"

const oops = {
  oops: { on: "tool.failed", counts: "tool.failed", atLeast: 1, cooldownMs: 0 },
} as const

const clipOf = (keys: Clip["keys"]): Clip => ({ toward: pleasant, keys })

/** Writes `value` to `channel` on every tick. */
const constant = (
  name: string,
  channel: keyof typeof faceProfile.channels,
  value: number
): Behavior<null> => ({
  name,
  channels: { [channel]: faceProfile.channels[channel] },
  init: () => null,
  step: (state) => ({ state, values: { [channel]: value } }),
})

/** A creature whose pool on `oops` plays `name`, the only clip it has. */
const playing = (
  name: string,
  clip: Clip,
  behaviors: readonly Behavior[] = []
): Creature => ({
  behaviors,
  moments: oops,
  clips: { [name]: clip },
  pools: { oops: { reactions: [name] } },
})

const fail: Partial<StepInput> = {
  events: [{ type: "tool.failed", id: "t1" }],
}

/** Steps `creature` for `ticks` ticks, with `inputs` by tick, and returns every frame and state. */
function run(
  creature: Creature,
  ticks: number,
  inputs: Readonly<Record<number, Partial<StepInput>>> = {},
  from: EngineState = createState(creature, { seed: 1, tickHz })
) {
  let state = from
  const frames = []
  const states = []
  for (let i = 0; i < ticks; i++) {
    const next = step(creature, state, {
      events: [],
      intents: [],
      skippedTicks: 0,
      ...inputs[i],
    })
    state = next.state
    frames.push(next.frame.channels)
    states.push(state)
  }
  return { frames, states }
}

/** The factors the player draws at `seed`, in order. */
function factorsAt(seed: number, count: number): number[] {
  const [low, high] = clipDefaults.factorBounds
  let stream = streamSeed(seed, "player")
  return Array.from({ length: count }, () => {
    const draw = nextRandom(stream)
    stream = draw.seed
    return low + (high - low) * draw.value
  })
}

/** The frames of `clip` cued at `size` and `factor` on the first tick, from that tick on. */
function cued(clip: Clip, size: number, ticks: number, factor = 1) {
  const creature: Creature = { behaviors: [], clips: { clip } }
  const state = createState(creature, { seed: 1, tickHz })
  return run(
    creature,
    ticks,
    {},
    {
      ...state,
      player: {
        ...state.player,
        play: { clip: "clip", size, factor, tick: 0 },
      },
    }
  ).frames
}

describe("a play", () => {
  const swing = clipOf({
    [mouth]: [
      [100, 0.6],
      [300, -0.3],
      [500, 0],
    ],
  })

  test("starts on the tick after its pick, eases to each key with smoothstep and ends at rest", () => {
    const { frames, states } = run(playing("swing", swing), 40, { 0: fail })
    const { factor } = states[0]!.player.play!
    const mouths = frames.map((channels) => channels[mouth]!)
    expect(mouths[0]).toBe(0)
    const shown = mouths.slice(1)
    expect(shown[0]).toBeGreaterThan(0)
    expect(shown[1]).toBeCloseTo(factor * 0.6 * (7 / 27), 12)
    expect(shown[5]).toBeCloseTo(factor * 0.6, 12)
    expect(shown[17]).toBeCloseTo(factor * -0.3, 12)
    expect(shown[29]).toBe(0)
    expect(shown.slice(29)).toEqual(Array(shown.length - 29).fill(0))
  })

  test("scales with its size, never its timing", () => {
    const small = cued(swing, 0.5, 40).map((channels) => channels[mouth]!)
    const large = cued(swing, 1.5, 40).map((channels) => channels[mouth]!)
    const moving = (values: number[]) =>
      values.flatMap((value, tick) => (value === 0 ? [] : [tick]))
    expect(moving(large)).toEqual(moving(small))
    large.forEach((value, tick) => {
      expect(value).toBeCloseTo(3 * small[tick]!, 12)
    })
  })

  test("rests a channel past its last key while another still moves", () => {
    const clip = clipOf({
      [mouth]: [
        [100, 0.5],
        [200, 0],
      ],
      "face.mouthOpenness": [
        [300, 0.5],
        [400, 0],
      ],
    })
    const frames = cued(clip, 1, 30)
    expect(frames.slice(12).map((channels) => channels[mouth])).toEqual(
      Array(18).fill(0)
    )
    expect(frames[17]!["face.mouthOpenness"]).toBe(0.5)
  })

  test("goes on across a skipped gap and session.start", () => {
    const creature = playing("swing", swing)
    const plain = run(creature, 30, { 0: fail }).frames
    const interrupted = run(creature, 30, {
      0: fail,
      3: { skippedTicks: 600 },
      4: { events: [{ type: "session.start" }] },
    }).frames
    expect(interrupted.map((channels) => channels[mouth])).toEqual(
      plain.map((channels) => channels[mouth])
    )
  })

  test("mixes under its own name, in name order with the behaviors", () => {
    const flick = clipOf({
      [mouth]: [
        [1000 / tickHz, 0.2],
        [2000 / tickHz, 0],
      ],
    })
    const creature = playing("m", flick, [
      constant("a", mouth, 0.1),
      constant("z", mouth, 0.6),
    ])
    const { frames, states } = run(creature, 2, { 0: fail })
    const { factor } = states[0]!.player.play!
    expect(frames[1]![mouth]).toBe(0.1 + factor * 0.2 + 0.6)
  })

  test("of one clip differs from every other play of it, never in its length", () => {
    const creature: Creature = {
      ...playing("swing", swing),
      pools: { oops: { reactions: ["swing"], silence: 0.5 } },
    }
    const apart = msToTicks(selectionDefaults.pauseMs, tickHz) + 1
    const firings = 12
    const { frames, states } = run(
      creature,
      firings * apart,
      Object.fromEntries(
        Array.from({ length: firings }, (_, i) => [
          i * apart,
          { events: [{ type: "tool.failed", id: `t${i}` }] },
        ])
      )
    )
    const plays = states.flatMap((state, tick) =>
      state.player.play?.tick === 0 ? [tick + 1] : []
    )
    expect(plays.length).toBeGreaterThanOrEqual(3)
    const shown = plays.map((start) => {
      const end = states.findIndex(
        (state, tick) => tick >= start && state.player.play === undefined
      )
      return frames.slice(start, end + 1).map((channels) => channels[mouth])
    })
    for (const mouths of shown) expect(mouths).toHaveLength(30)
    expect(new Set(shown.map((mouths) => JSON.stringify(mouths))).size).toBe(
      plays.length
    )
  })
})

describe("a play's factor", () => {
  const [low, high] = clipDefaults.factorBounds
  const swing = clipOf({
    [mouth]: [
      [100, 0.6],
      [200, 0],
    ],
  })
  const creature = playing("swing", swing)
  const pickedAt = (seed: number) =>
    run(creature, 1, { 0: fail }, createState(creature, { seed, tickHz }))
      .states[0]!.player.play!.factor

  test("is the first draw of the player's stream, within its bounds, over many seeds", () => {
    const factors = Array.from({ length: 500 }, (_, i) => pickedAt(i + 1))
    factors.forEach((factor, i) => {
      expect(factor).toBe(factorsAt(i + 1, 1)[0])
      expect(factor).toBeGreaterThanOrEqual(low)
      expect(factor).toBeLessThanOrEqual(high)
    })
    expect(Math.min(...factors)).toBeLessThan(low + 0.05)
    expect(Math.max(...factors)).toBeGreaterThan(high - 0.05)
  })

  test("is spent by a cue a wake tick drops: the next play draws the stream's second", () => {
    const { states } = run(creature, 3, {
      0: fail,
      1: { skippedTicks: 10 * tickHz },
      2: {
        events: [{ type: "session.start" }, { type: "tool.failed", id: "t2" }],
      },
    })
    const [first, second] = factorsAt(1, 2)
    expect(states[0]!.player.play!.factor).toBe(first)
    expect(states[1]!.player.play).toBeUndefined()
    expect(states[2]!.player.play!.factor).toBe(second)
  })
})

describe("the eyes", () => {
  const squint = clipOf({
    [eyes]: [
      [100, -0.9],
      [200, -0.6],
      [400, 0],
    ],
  })

  test("never go below the floor, at any size and factor", () => {
    for (const size of [0.5, 1, 1.5]) {
      for (const factor of clipDefaults.factorBounds) {
        for (const channels of cued(squint, size, 30, factor)) {
          expect(channels[eyes]).toBeGreaterThanOrEqual(clipDefaults.eyeFloor)
        }
      }
    }
  })

  test("reach the floor at a size that would take them below it, keeping the clip's shape", () => {
    const at = (size: number) =>
      cued(squint, size, 30).map((channels) => 1 - channels[eyes]!)
    const small = at(0.5)
    const large = at(1.5)
    const scale = (1 - clipDefaults.eyeFloor) / 0.9
    expect(Math.min(...large.map((closed) => 1 - closed))).toBeCloseTo(
      clipDefaults.eyeFloor,
      12
    )
    large.forEach((closed, tick) => {
      expect(closed).toBeCloseTo((scale / 0.5) * small[tick]!, 12)
    })
  })
})

describe("the player as a writer", () => {
  /** From its third tick, asks every tick to hold the mouth for 2 ticks. */
  const hog: Behavior<number> = {
    name: "hog",
    channels: { [mouth]: faceProfile.channels[mouth] },
    claims: [mouth],
    init: () => 0,
    step: (tick, { holding }) => ({
      state: tick + 1,
      values: { [mouth]: holding ? -0.5 : 0 },
      ...(!holding && tick >= 2 ? { claim: 2 } : {}),
    }),
  }
  const flick = clipOf({
    [mouth]: [
      [50, 0.5],
      [100, 0],
    ],
  })

  test("is frozen by a claim granted while it rests mid-play, and resumes where it stopped", () => {
    const twice = clipOf({
      [mouth]: [
        [50, 0.5],
        [100, 0],
        [150, 0.5],
        [200, 0],
      ],
    })
    const { frames, states } = run(playing("twice", twice, [hog]), 16, {
      1: fail,
    })
    const { factor } = states[1]!.player.play!
    const alone = cued(twice, 1, 12, factor).map((channels) => channels[mouth])
    const mouths = frames.map((channels) => channels[mouth])
    expect(Object.keys(states[6]!.claims)).toEqual([])
    expect(Object.keys(states[7]!.claims)).toEqual(["hog"])
    expect(mouths.slice(2, 8)).toEqual(alone.slice(0, 6))
    expect(mouths.slice(8, 10)).toEqual([-0.5, -0.5])
    expect(mouths.slice(10, 16)).toEqual(alone.slice(6, 12))
  })

  test("keeps a claim off its channels while it moves them, and lets it in on its last tick, at rest", () => {
    const creature = playing("flick", flick, [hog])
    const { frames, states } = run(creature, 10, { 1: fail })
    const { factor } = states[1]!.player.play!
    expect(frames.slice(2, 8).map((channels) => channels[mouth])).toEqual(
      cued(flick, 1, 6, factor).map((channels) => channels[mouth])
    )
    expect(Object.keys(states[6]!.claims)).toEqual([])
    expect(Object.keys(states[7]!.claims)).toEqual(["hog"])
  })
})

test("a creature with clips and no behaviors has every channel its clips write, at rest", () => {
  const creature: Creature = {
    behaviors: [],
    clips: {
      wink: clipOf({
        [eyes]: [
          [100, -0.5],
          [200, 0],
        ],
        [mouth]: [
          [100, 0.5],
          [200, 0],
        ],
      }),
    },
  }
  const [channels] = run(creature, 1).frames
  expect(channels).toEqual({
    "affect.energy": 0,
    "affect.pleasantness": 0,
    [eyes]: 1,
    [mouth]: 0,
  })
})

describe("createState rejects", () => {
  /** Expects createState to throw an error that names the problem. */
  const reject = (
    problem: RegExp,
    clips: Clips,
    behaviors: readonly Behavior[] = []
  ) =>
    expect(() =>
      createState({ behaviors, clips }, { seed: 1, tickHz })
    ).toThrow(problem)
  const valid = clipOf({
    [mouth]: [
      [100, 0.5],
      [200, 0],
    ],
  })
  const keyed = (keys: Clip["keys"]) => ({ clip: clipOf(keys) })

  test("a clip named like a behavior", () => {
    reject(/both named a/, { a: valid }, [constant("a", mouth, 0)])
  })

  test.each(["selection", "attention", "player"])("a clip named %s", (name) => {
    reject(/random stream/, { [name]: valid })
  })

  test("a behavior named player", () => {
    reject(/random stream/, {}, [constant("player", mouth, 0)])
  })

  test.each(["body.tail", "affect.energy", "face.nose"])(
    "a clip moving %s, outside every body profile",
    (channel) => {
      reject(
        /no body profile/,
        keyed({
          [channel]: [
            [100, 0.5],
            [200, 0],
          ],
        })
      )
    }
  )

  test.each(["face.gazeX", "face.gazeY"])("a clip moving %s", (channel) => {
    reject(
      /gaze/,
      keyed({
        [channel]: [
          [100, 0.5],
          [200, 0],
        ],
      })
    )
  })

  test.each<readonly ClipKey[]>([
    [
      [100, 0.5],
      [Number.POSITIVE_INFINITY, 0],
    ],
    [
      [100, Number.NaN],
      [200, 0],
    ],
  ])("a key that isn't finite: %j, %j", (...keys) => {
    reject(/finite/, keyed({ [mouth]: keys }))
  })

  test.each([0, -10])("a key at %d ms", (atMs) => {
    reject(
      /after the cue/,
      keyed({
        [mouth]: [
          [atMs, 0.5],
          [200, 0],
        ],
      })
    )
  })

  test.each([
    [100, 100],
    [100, 105],
    [200, 100],
  ])("a key at %d ms, then one at %d ms", (first, second) => {
    reject(
      /later tick/,
      keyed({
        [mouth]: [
          [first, 0.5],
          [second, 0],
        ],
      })
    )
  })

  test("a channel whose last key isn't at rest", () => {
    reject(
      /at rest/,
      keyed({
        [mouth]: [
          [100, 0.5],
          [200, 0.1],
        ],
      })
    )
  })

  test("a channel with no key", () => {
    reject(/no key/, keyed({ [mouth]: [] }))
  })

  test("a clip with no channel", () => {
    reject(/no channel/, keyed({}))
  })

  test.each([
    { pleasantness: 0, energy: 0 },
    { pleasantness: Number.NaN, energy: 1 },
    { pleasantness: 1, energy: Number.POSITIVE_INFINITY },
  ])("a clip toward %o", (toward) => {
    reject(/direction/, { clip: { ...valid, toward } })
  })

  test("but accepts a clip that keys several channels", () => {
    expect(() =>
      createState(
        {
          behaviors: [],
          clips: keyed({
            [mouth]: [
              [100, 0.5],
              [200, 0],
            ],
            [eyes]: [
              [17, -0.1],
              [34, 0],
            ],
          }),
        },
        { seed: 1, tickHz }
      )
    ).not.toThrow()
  })
})
