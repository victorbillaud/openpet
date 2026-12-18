import { describe, expect, test } from "vitest"
import {
  clipDefaults,
  createState,
  faceProfile,
  feelLevels,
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
  type Fact,
  type Intent,
  type LifecycleEvent,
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
      shown: [],
      skippedTicks: 0,
      ...inputs[i],
    })
    state = next.state
    frames.push(next.frame.channels)
    states.push(state)
  }
  return { frames, states }
}

/** The factors the player draws at `seed` from the stream `key`, in order. */
function factorsAt(seed: number, count: number, key = "player"): number[] {
  const [low, high] = clipDefaults.factorBounds
  let stream = streamSeed(seed, key)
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

  test("goes on across a skipped gap, an interrupt and session.start", () => {
    const creature = playing("swing", swing)
    const plain = run(creature, 30, { 0: fail }).frames
    const cut = run(creature, 30, {
      0: fail,
      3: { skippedTicks: 600 },
      4: { events: [{ type: "session.start" }] },
      5: { interrupted: true },
    }).frames
    expect(cut.map((channels) => channels[mouth])).toEqual(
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
    // Three eighths of the clip's last bit: each is lost when added to the
    // clip's value alone, and the two added first carry into it, whatever the
    // factor.
    const speck = 3 * 2 ** -58
    const creature = playing("m", flick, [
      constant("a", mouth, speck),
      constant("z", mouth, speck),
    ])
    const { frames, states } = run(creature, 2, { 0: fail })
    const { factor } = states[0]!.player.play!
    expect(frames[1]![mouth]).toBe(factor * 0.2)
    expect(speck + speck + factor * 0.2).not.toBe(factor * 0.2)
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

  test.each(["selection", "attention", "player", "do"])(
    "a clip named %s",
    (name) => {
      reject(/random stream/, { [name]: valid })
    }
  )

  test.each(["player", "do"])("a behavior named %s", (name) => {
    reject(/random stream/, {}, [constant(name, mouth, 0)])
  })

  test.each([
    "",
    "Wave",
    "aB",
    "a_b",
    "a b",
    "a/>",
    "é",
    "a\n",
    "-a",
    "1a",
    "a".repeat(33),
  ])("a do named %j even if its clip exists", (name) => {
    const creature = { behaviors: [], clips: { [name]: valid } }
    const options = { seed: 1, tickHz }
    expect(() => createState(creature, options)).not.toThrow()
    expect(() =>
      createState({ ...creature, intents: { do: [name] } }, options)
    ).toThrow(RangeError)
  })

  test.each(['{"do":[["valid"]]}', '{"do":[{"toString":null}]}'])(
    "a non-string do name without coercing it in %s",
    (json) => {
      expect(() =>
        createState(
          { behaviors: [], clips: { valid }, intents: JSON.parse(json) },
          { seed: 1, tickHz }
        )
      ).toThrow(RangeError)
    }
  )

  test("a do of something that isn't a clip", () => {
    expect(() =>
      createState(
        { behaviors: [], clips: { valid }, intents: { do: ["valid", "nope"] } },
        { seed: 1, tickHz }
      )
    ).toThrow(/do nope, which isn't one of its clips/)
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

describe("a do", () => {
  const flick = clipOf({
    [mouth]: [
      [50, 0.5],
      [100, 0],
    ],
  })
  const wink = clipOf({
    [eyes]: [
      [50, -0.5],
      [100, 0],
    ],
  })
  /** Selection plays flick on oops. The mind may do flick and wink, not shrug. */
  const creature: Creature = {
    behaviors: [],
    moments: oops,
    clips: { flick, wink, shrug: flick },
    pools: { oops: { reactions: ["flick"] } },
    intents: { do: ["flick", "wink"] },
  }
  const pauseTicks = msToTicks(selectionDefaults.pauseMs, tickHz)
  const doing = (...clips: string[]): Partial<StepInput> => ({
    intents: clips.map((clip) => ({ verb: "do", clip })),
  })
  const doSeed = streamSeed(1, "do")
  const isPause = ({ key }: Fact) =>
    key.kind === "reaction" || key.kind === "do"

  test("plays a declared clip from the next tick, sized by the live feel, with a factor from its own stream, and writes its pause", () => {
    const { frames, states } = run(creature, 3, { 0: doing("flick") })
    expect(states[0]!.player).toEqual({
      seed: streamSeed(1, "player"),
      doSeed: nextRandom(doSeed).seed,
      play: {
        clip: "flick",
        size: 1,
        factor: factorsAt(1, 1, "do")[0],
        tick: 0,
      },
    })
    expect(states[0]!.memory).toEqual([
      { key: { kind: "do", name: "flick" }, until: pauseTicks },
    ])
    expect(frames[0]![mouth]).toBe(0)
    expect(frames[1]![mouth]).toBeGreaterThan(0)
  })

  test.each([
    ["a do", doing("flick")],
    ["a reaction", fail],
  ])(
    "is dropped while %s's clip plays, even after session.start cleared every pause",
    (_, first) => {
      const { states } = run(creature, 3, {
        0: first,
        2: { events: [{ type: "session.start" }], ...doing("wink") },
      })
      expect(states[2]!.memory).toEqual([])
      expect(states[2]!.player.play).toEqual({
        ...states[0]!.player.play,
        tick: 2,
      })
      expect(states[2]!.player.doSeed).toBe(states[0]!.player.doSeed)
    }
  )

  test("is dropped under a reaction's pause after its clip ended, and plays on the pause's expiry tick", () => {
    const { states } = run(creature, pauseTicks + 1, {
      0: fail,
      100: doing("wink"),
      [pauseTicks - 1]: doing("wink"),
      [pauseTicks]: doing("wink"),
    })
    expect(states[99]!.player.play).toBeUndefined()
    for (const tick of [100, pauseTicks - 1]) {
      expect(states[tick]!.player).toEqual({
        seed: states[0]!.player.seed,
        doSeed,
      })
      expect(states[tick]!.memory.filter(isPause)).toEqual(
        states[0]!.memory.filter(isPause)
      )
    }
    expect(states[pauseTicks]!.player.play!.clip).toBe("wink")
  })

  describe("is dropped while a claim holds one of its channels", () => {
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
    const hogged = { ...creature, behaviors: [hog] }

    test.each([2, 3])("on tick %i", (tick) => {
      const { states } = run(hogged, tick + 1, { [tick]: doing("flick") })
      expect(Object.keys(states[tick]!.claims)).toEqual(["hog"])
      expect(states[tick]!.player).toEqual({
        seed: streamSeed(1, "player"),
        doSeed,
      })
    })

    test("and plays a clip of other channels", () => {
      const { states } = run(hogged, 3, { 2: doing("wink") })
      expect(states[2]!.player.play!.clip).toBe("wink")
    })
  })

  describe.each([0.5, 2])("at expressiveness %s", (expressiveness) => {
    /** Two seconds after a failure that moves pleasantness by `pleasantness`. */
    const after = (pleasantness: number) =>
      run(
        {
          behaviors: [],
          clips: { flick },
          intents: { do: ["flick"] },
          appraisal: { "tool.failed": { pleasantness } },
          character: {
            baseline: { pleasantness: 0, energy: 0 },
            expressiveness,
          },
        },
        31,
        { 0: fail, 30: doing("flick") }
      ).states[30]!.player.play

    test("is dropped when the observed affect pulls against its clip by more than slightly", () => {
      expect(-0.11 * expressiveness).toBeLessThan(
        -feelLevels.slightly * expressiveness
      )
      expect(after(-0.11)).toBeUndefined()
    })

    test("plays when it pulls against it by less", () => {
      expect(after(-0.09)!.clip).toBe("flick")
    })
  })

  test("is never dropped by a feel against its clip, only shrunk", () => {
    const { states } = run(
      { ...creature, intents: { feel: ["concerned"], do: ["flick"] } },
      31,
      {
        0: {
          intents: [{ verb: "feel", emotion: "concerned", level: "strongly" }],
        },
        30: doing("flick"),
      }
    )
    expect(states[30]!.player.play).toMatchObject({
      clip: "flick",
      size: clipDefaults.sizeBounds[0],
    })
  })

  test("holds a later do of another clip until its pause's exact expiry tick", () => {
    const { states } = run(creature, pauseTicks + 1, {
      0: doing("flick"),
      [pauseTicks - 1]: doing("wink"),
      [pauseTicks]: doing("wink"),
    })
    expect(states[pauseTicks - 1]!.player.play).toBeUndefined()
    expect(states[pauseTicks]!.player.play!.clip).toBe("wink")
  })

  test("never holds a reaction: a moment that fires after its clip ended plays", () => {
    const { states } = run(creature, 101, { 0: doing("flick"), 100: fail })
    expect(states[100]!.player.play).toMatchObject({ clip: "flick", tick: 0 })
    expect(states[100]!.player.seed).not.toBe(states[99]!.player.seed)
  })

  test("is dropped on the tick selection picks", () => {
    const { states } = run(creature, 1, { 0: { ...fail, ...doing("wink") } })
    expect(states[0]!.player.play!.clip).toBe("flick")
    expect(states[0]!.player.doSeed).toBe(doSeed)
    expect(states[0]!.memory.some(({ key }) => key.kind === "do")).toBe(false)
  })

  test("of several in one tick, the last that passes plays, with one draw", () => {
    const { states } = run(creature, 1, {
      0: doing("flick", "wink", "shrug"),
    })
    expect(states[0]!.player).toEqual({
      seed: streamSeed(1, "player"),
      doSeed: nextRandom(doSeed).seed,
      play: {
        clip: "wink",
        size: 1,
        factor: factorsAt(1, 1, "do")[0],
        tick: 0,
      },
    })
    expect(states[0]!.memory).toEqual([
      { key: { kind: "do", name: "wink" }, until: pauseTicks },
    ])
  })

  test("rolls no silence chance and leaves every bag as it was", () => {
    const tick = pauseTicks + 10
    const { states } = run(creature, tick + 1, {
      0: fail,
      [tick]: doing("wink"),
    })
    expect(states[tick]!.player.play!.clip).toBe("wink")
    expect(states[tick]!.selection).toEqual(states[tick - 1]!.selection)
  })

  test.each<[string, Partial<StepInput>]>([
    ["a skipped gap", { skippedTicks: 10 }],
    ["an interrupt", { interrupted: true }],
  ])("cued before %s keeps its pause and its draw spent", (_, cut) => {
    const expiry = pauseTicks - (cut.skippedTicks ?? 0)
    const { states } = run(creature, expiry + 1, {
      0: doing("flick"),
      1: cut,
      2: doing("wink"),
      [expiry - 1]: doing("wink"),
      [expiry]: doing("wink"),
    })
    const [first, second] = factorsAt(1, 2, "do")
    expect(states[0]!.player.play!.factor).toBe(first)
    expect(states[1]!.player.play).toBeUndefined()
    expect(states[1]!.memory).toEqual(states[0]!.memory)
    expect(states[2]!.player.play).toBeUndefined()
    expect(states[expiry - 1]!.player.play).toBeUndefined()
    expect(states[expiry]!.player.play).toMatchObject({
      clip: "wink",
      factor: second,
    })
  })

  test("plays while a moment fires, which picks nothing and advances nothing: the known gap", () => {
    const { states } = run(creature, 3, { 0: doing("flick"), 2: fail })
    expect(states[2]!.memory.some(({ key }) => key.kind === "moment")).toBe(
      true
    )
    expect(states[2]!.player.play).toMatchObject({ clip: "flick", tick: 2 })
    expect(states[2]!.selection).toEqual(states[0]!.selection)
    expect(states[2]!.memory.filter(isPause)).toEqual(
      states[0]!.memory.filter(isPause)
    )
  })

  test("never shifts a reaction's factor", () => {
    const reacted = (inputs: Readonly<Record<number, Partial<StepInput>>>) =>
      run(creature, 101, { ...inputs, 100: fail }).states[100]!.player.play
    const plain = reacted({})
    expect(plain!.factor).toBe(factorsAt(1, 1)[0])
    expect(reacted({ 0: doing("flick") })).toEqual(plain)
  })

  test("of a clip the creature doesn't declare changes nothing, whether the clip exists or not", () => {
    const quiet = run(creature, 10)
    const undeclared = run(creature, 10, { 0: doing("shrug", "nope") })
    expect(undeclared.states).toEqual(quiet.states)
    expect(undeclared.frames).toEqual(quiet.frames)
  })
})

test("a playing clip costs work for each of its keys", () => {
  const workOf = (keys: readonly ClipKey[]) => {
    const creature = playing("flick", clipOf({ [mouth]: keys }))
    const { states } = run(creature, 1, { 0: fail })
    return step(creature, states[0]!, {
      events: [],
      intents: [],
      shown: [],
      skippedTicks: 0,
    }).work
  }
  const short: ClipKey[] = [[1000, 0]]
  const long: ClipKey[] = [[100, 0.5], [200, 0.2], [300, 0.4], ...short]
  expect(workOf(long) - workOf(short)).toBe(long.length - short.length)
})

test.each(["wave", "constructor"])(
  "an intent with the unknown verb %s changes nothing",
  (verb) => {
    const creature: Creature = { behaviors: [] }
    const intents = [{ verb, clip: "flick" } as unknown as Intent]
    const quiet = run(creature, 3)
    const unknown = run(creature, 3, { 0: { intents } })
    expect(unknown.states).toEqual(quiet.states)
    expect(unknown.frames).toEqual(quiet.frames)
  }
)

describe("a do toward pleasant", () => {
  const flick = clipOf({
    [mouth]: [
      [50, 0.5],
      [100, 0],
    ],
  })
  const creature: Creature = {
    behaviors: [],
    clips: {
      flick,
      shrug: { ...flick, toward: { pleasantness: -1, energy: 0 } },
      perk: { ...flick, toward: { pleasantness: 0, energy: 1 } },
    },
    intents: { do: ["flick", "shrug", "perk"] },
  }
  type Type = LifecycleEvent["type"]
  const root = (type: Type, id: string) => ({ type, id }) as LifecycleEvent
  const sub = (type: Type, id: string) =>
    ({ type, id, agent: "a1" }) as LifecycleEvent
  const failing: Readonly<Record<number, readonly LifecycleEvent[]>> = {
    0: [root("turn.started", "r"), root("tool.started", "t0")],
    1: [root("tool.started", "t1")],
    2: [root("tool.failed", "t1")],
  }
  /** The clip the do of `clip` on the last tick plays, after `log`. */
  function played(
    log: Readonly<Record<number, readonly LifecycleEvent[]>>,
    clip = "flick"
  ) {
    const last = Math.max(...Object.keys(log).map(Number)) + 1
    const inputs: Record<number, Partial<StepInput>> = {}
    for (const [tick, events] of Object.entries(log)) inputs[+tick] = { events }
    inputs[last] = { intents: [{ verb: "do", clip }] }
    return run(creature, last + 1, inputs).states[last]!.player.play?.clip
  }

  test("is dropped while the root agent's open turn has a failure with no success since", () => {
    expect(played(failing)).toBeUndefined()
  })

  const subFailing: Readonly<Record<number, readonly LifecycleEvent[]>> = {
    0: [root("turn.started", "r"), sub("turn.started", "s")],
    1: [sub("tool.started", "t1")],
    2: [sub("tool.failed", "t1")],
  }

  test("is dropped while a subagent's open turn has a failure with no success since", () => {
    expect(played(subFailing)).toBeUndefined()
  })

  test.each<[string, readonly LifecycleEvent[]]>([
    [
      "a root tool's success",
      [root("tool.started", "t2"), root("tool.succeeded", "t2")],
    ],
    ["the root turn's end", [root("turn.ended", "r")]],
  ])("stays dropped for a subagent's failure after %s", (_, events) => {
    expect(played({ ...subFailing, 3: events })).toBeUndefined()
  })

  test.each<[string, readonly LifecycleEvent[]]>([
    [
      "a later tool of the subagent succeeds",
      [sub("tool.started", "t2"), sub("tool.succeeded", "t2")],
    ],
    ["the subagent's turn ends", [sub("turn.ended", "s")]],
  ])("plays once %s", (_, events) => {
    expect(played({ ...subFailing, 3: events })).toBe("flick")
  })

  test.each(["shrug", "perk"])(
    "of %s, a clip not toward pleasant, still plays then",
    (clip) => {
      expect(played(failing, clip)).toBe(clip)
    }
  )

  test("stays dropped when a newer failure came after the succeeding tool started", () => {
    expect(
      played({
        ...failing,
        3: [root("tool.started", "t2")],
        4: [root("tool.started", "t3"), root("tool.failed", "t3")],
        5: [root("tool.succeeded", "t2")],
      })
    ).toBeUndefined()
  })

  test("plays once a root tool that started after the failure succeeds", () => {
    expect(
      played({
        ...failing,
        3: [root("tool.started", "t2")],
        4: [root("tool.succeeded", "t2")],
      })
    ).toBe("flick")
  })

  test.each<[string, readonly LifecycleEvent[]]>([
    ["a root tool that started before it", [root("tool.succeeded", "t0")]],
    ["a tool with no open start", [root("tool.succeeded", "t9")]],
    [
      "another agent's tool",
      [sub("turn.started", "s"), sub("tool.started", "t2")],
    ],
  ])("stays dropped after a success of %s", (_, events) => {
    const log = { ...failing, 3: events, 4: [sub("tool.succeeded", "t2")] }
    expect(played(log)).toBeUndefined()
  })

  test.each<[string, readonly LifecycleEvent[]]>([
    ["turn.ended", [root("turn.ended", "r")]],
    ["turn.failed", [root("turn.failed", "r")]],
    ["turn.cancelled", [root("turn.cancelled", "r")]],
    ["a new root turn", [root("turn.started", "r2")]],
    ["session.start", [{ type: "session.start" }]],
  ])("plays once %s closes the root turn", (_, events) => {
    expect(played({ ...failing, 3: events })).toBe("flick")
  })

  test("stays dropped after an end of a turn that isn't open", () => {
    expect(played({ ...failing, 3: [root("turn.ended", "x")] })).toBeUndefined()
  })

  test.each<[string, Readonly<Record<number, readonly LifecycleEvent[]>>]>([
    [
      "a root failure with no root turn open",
      { 0: [root("tool.failed", "t1")] },
    ],
    [
      "a subagent's failure with no turn of its own open",
      {
        0: [root("turn.started", "r")],
        1: [sub("tool.failed", "t1")],
      },
    ],
    [
      "a cancelled root tool",
      { 0: [root("turn.started", "r"), root("tool.cancelled", "t1")] },
    ],
  ])("plays after %s", (_, log) => {
    expect(played(log)).toBe("flick")
  })
})
