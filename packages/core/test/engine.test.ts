import {
  affectChannels,
  agentChannels,
  attentionChannels,
  reflexChannels,
} from "@openpet/contract"
import { describe, expect, test } from "vitest"
import {
  createState,
  faceProfile,
  nextRandom,
  randomInt,
  step,
  type Affect,
  type Behavior,
  type Creature,
} from "../src/index.ts"

function draws(seed: number, count: number) {
  const values: number[] = []
  for (let i = 0; i < count; i++) {
    const next = nextRandom(seed)
    values.push(next.value)
    seed = next.seed
  }
  return values
}

const counter: Behavior<{ seed: number; count: number }> = {
  name: "counter",
  channels: {
    "body.count": {
      range: [0, Infinity],
      blend: "add",
      interpolation: "linear",
    },
  },
  init: (seed) => ({ seed, count: 0 }),
  step: (state) => ({
    state: { ...state, count: state.count + 1 },
    values: { "body.count": state.count },
  }),
}

function noiseNamed(name: string): Behavior<{ seed: number }> {
  return {
    name,
    channels: {
      [`body.${name}`]: {
        range: [0, 1],
        blend: "add",
        interpolation: "linear",
      },
    },
    init: (seed) => ({ seed }),
    step: (state) => {
      const { value, seed } = nextRandom(state.seed)
      return { state: { seed }, values: { [`body.${name}`]: value } }
    },
  }
}

const noise = noiseNamed("noise")

function run(creature: Creature, seed: number, ticks: number) {
  let state = createState(creature, { seed, tickHz: 60 })
  const frames = []
  for (let i = 0; i < ticks; i++) {
    const next = step(creature, state)
    frames.push(next.frame)
    state = next.state
  }
  return frames
}

describe("seeded randomness", () => {
  test("the same seed draws the same values", () => {
    expect(draws(42, 100)).toEqual(draws(42, 100))
  })

  test("a different seed draws different values", () => {
    expect(draws(42, 10)).not.toEqual(draws(43, 10))
  })

  test("values stay in [0, 1)", () => {
    for (const value of draws(1, 10_000)) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(1)
    }
  })

  test("random integers cover both bounds and nothing outside", () => {
    const seen = new Set<number>()
    let seed = 5
    for (let i = 0; i < 1000; i++) {
      const next = randomInt(seed, 3, 6)
      seen.add(next.value)
      seed = next.seed
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6])
  })
})

describe("the engine step", () => {
  test("frames carry consecutive integer ticks from zero", () => {
    expect(run({ behaviors: [counter] }, 1, 4).map((f) => f.tick)).toEqual([
      0, 1, 2, 3,
    ])
  })

  test("the same seed gives the same frames", () => {
    const creature = { behaviors: [counter, noise] }
    expect(run(creature, 9, 50)).toEqual(run(creature, 9, 50))
  })

  test("behavior order never changes the frames", () => {
    expect(run({ behaviors: [counter, noise] }, 9, 50)).toEqual(
      run({ behaviors: [noise, counter] }, 9, 50)
    )
  })

  test("adding a behavior never shifts another behavior's draws", () => {
    const channel = (creature: Creature) =>
      run(creature, 9, 50).map((frame) => frame.channels["body.noise"])
    expect(channel({ behaviors: [noiseNamed("other"), noise] })).toEqual(
      channel({ behaviors: [noise] })
    )
  })

  test("two behaviors of one kind draw different values", () => {
    const [frame] = run({ behaviors: [noiseNamed("a"), noiseNamed("b")] }, 9, 1)
    expect(frame!.channels["body.a"]).not.toBe(frame!.channels["body.b"])
  })

  test("frames list channels in name order whatever the behavior order", () => {
    const [frame] = run({ behaviors: [noiseNamed("b"), noiseNamed("a")] }, 1, 1)
    expect(Object.keys(frame!.channels)).toEqual([
      "affect.energy",
      "affect.pleasantness",
      "agent.speaking",
      "agent.thinking",
      "agent.waiting",
      "agent.working",
      "attention.x",
      "attention.y",
      "body.a",
      "body.b",
      "reflex.blink",
      "reflex.breath",
    ])
  })

  test("a renderer can't change a frame", () => {
    const [frame] = run({ behaviors: [noise] }, 1, 1)
    expect(() => {
      ;(frame!.channels as Record<string, number>)["body.noise"] = 42
    }).toThrow(TypeError)
  })

  test("publishes no event yet, in a list a renderer can't change", () => {
    const creature = { behaviors: [noise] }
    const state = createState(creature, { seed: 1, tickHz: 60 })
    const { events } = step(creature, state)
    expect(events).toEqual([])
    expect(Object.isFrozen(events)).toBe(true)
  })

  test("a behavior writing a channel it didn't declare is rejected", () => {
    const stray: Behavior<null> = {
      name: "stray",
      channels: {
        "body.stray": { range: [0, 1], blend: "add", interpolation: "linear" },
      },
      init: () => null,
      step: (state) => ({
        state,
        values: { "body.stray": 0, "body.noise": 1 },
      }),
    }
    expect(() => run({ behaviors: [noise, stray] }, 1, 1)).toThrow(
      /stray.*body.noise/
    )
  })

  test.each([NaN, Infinity, undefined])(
    "a behavior writing %s is rejected",
    (value) => {
      const broken: Behavior<null> = {
        name: "broken",
        channels: {
          "body.broken": {
            range: [0, 1],
            blend: "add",
            interpolation: "linear",
          },
        },
        init: () => null,
        step: (state) => ({
          state,
          values: { "body.broken": value as number },
        }),
      }
      expect(() => run({ behaviors: [broken] }, 1, 1)).toThrow(/body.broken/)
    }
  )

  test.each([2 ** 32 + 7, 7.5, NaN])("seed %d is rejected", (seed) => {
    expect(() =>
      createState({ behaviors: [noise] }, { seed, tickHz: 60 })
    ).toThrow(/seed/)
  })

  test("each behavior finds its own state whatever the behavior order", () => {
    const from = (name: string, start: number): Behavior<number> => ({
      name,
      channels: {
        [`body.${name}`]: {
          range: [0, Infinity],
          blend: "add",
          interpolation: "linear",
        },
      },
      init: () => start,
      step: (count) => ({
        state: count + 1,
        values: { [`body.${name}`]: count },
      }),
    })
    const [low, high] = [from("low", 0), from("high", 100)]
    const state = createState(
      { behaviors: [low, high] },
      { seed: 1, tickHz: 60 }
    )
    const { frame } = step({ behaviors: [high, low] }, state)
    expect(frame.channels).toMatchObject({ "body.high": 100, "body.low": 0 })
  })

  test("a creature with two behaviors of one name is rejected on resume", () => {
    const state = createState({ behaviors: [counter] }, { seed: 1, tickHz: 60 })
    expect(() => step({ behaviors: [counter, counter] }, state)).toThrow(
      /counter/
    )
  })

  test("a state with no entry for a behavior is rejected", () => {
    const state = createState({ behaviors: [counter] }, { seed: 1, tickHz: 60 })
    expect(() => step({ behaviors: [counter, noise] }, state)).toThrow(/noise/)
  })

  test("a step leaves its input state untouched", () => {
    const creature = { behaviors: [counter, noise] }
    const state = createState(creature, { seed: 3, tickHz: 60 })
    const before = structuredClone(state)
    step(creature, state)
    expect(state).toEqual(before)
  })

  test("two behaviors with one name are rejected", () => {
    const other = { ...noise, name: "counter" }
    expect(() =>
      createState({ behaviors: [counter, other] }, { seed: 1, tickHz: 60 })
    ).toThrow(/counter/)
  })
})

describe("frame time", () => {
  /** Steps the creature once per entry, skipping that many ticks before it. */
  function timesOf(tickHz: number, skips: readonly number[]) {
    const creature = { behaviors: [counter, noise] }
    let state = createState(creature, { seed: 4, tickHz })
    return skips.map((skippedTicks) => {
      const next = step(creature, state, {
        events: [],
        intents: [],
        shown: [],
        skippedTicks,
      })
      state = next.state
      return next.frame.timeMs
    })
  }

  test.each([60, 30, 144])(
    "is each frame's lived tick times 1000 over the tick rate at %i Hz",
    (tickHz) => {
      const skips = [0, 0, 0, 7, 0, 0, 250_000, 0, 1, 0]
      let lived = -1
      const expected = skips.map((skipped) => {
        lived += skipped + 1
        return (lived * 1000) / tickHz
      })
      expect(timesOf(tickHz, skips)).toEqual(expected)
    }
  )

  test("a step with skipped ticks moves it by those ticks plus one tick", () => {
    const [, before, after] = timesOf(60, [0, 0, 500])
    expect(after! - before!).toBeCloseTo((501 * 1000) / 60, 9)
  })

  test("is the same on two runs", () => {
    const skips = Array.from({ length: 2000 }, (_, i) =>
      i % 300 === 299 ? 7200 : 0
    )
    expect(timesOf(60, skips)).toEqual(timesOf(60, skips))
  })

  test("is never accumulated: every whole second of lived time is exact", () => {
    const skips = Array.from({ length: 60 * 600 }, (_, i) =>
      i % 997 === 996 ? 13 : 0
    )
    let lived = -1
    let seconds = 0
    timesOf(60, skips).forEach((timeMs, i) => {
      lived += skips[i]! + 1
      if (lived % 60 !== 0) return
      expect(timeMs).toBe((lived / 60) * 1000)
      seconds++
    })
    expect(seconds).toBeGreaterThan(500)
  })
})

describe("channels and body profiles", () => {
  const writing = (
    channel: string,
    meta: Behavior["channels"][string]
  ): Behavior<null> => ({
    name: "writer",
    channels: { [channel]: meta },
    init: () => null,
    step: (state) => ({ state, values: { [channel]: 1 } }),
  })
  const create = (behavior: Behavior) =>
    createState({ behaviors: [behavior] }, { seed: 1, tickHz: 60 })
  const lid = faceProfile.channels["face.eyeOpenness"]

  test("a profile channel with its profile's metadata is accepted", () => {
    const [frame] = run({ behaviors: [writing("face.eyeOpenness", lid)] }, 1, 1)
    expect(frame!.channels["face.eyeOpenness"]).toBe(1)
  })

  test.each([
    ["range top", { ...lid, range: [0, 2] as const }],
    ["range bottom", { ...lid, range: [-1, 1] as const }],
    ["blend mode", { ...lid, blend: "add" as const }],
  ])("a profile channel with another %s is rejected", (_, meta) => {
    expect(() => create(writing("face.eyeOpenness", meta))).toThrow(
      /face.eyeOpenness.*face profile/
    )
  })

  test.each([
    [1.5, 1],
    [-0.4, -0.4],
    [-3, -1],
  ])(
    "a mouth curve of %d shows as %d, clamped to the profile's range",
    (value, shown) => {
      const smile: Behavior<null> = {
        name: "smile",
        channels: {
          "face.mouthCurve": faceProfile.channels["face.mouthCurve"],
        },
        init: () => null,
        step: (state) => ({ state, values: { "face.mouthCurve": value } }),
      }
      const [frame] = run({ behaviors: [smile] }, 1, 1)
      expect(frame!.channels["face.mouthCurve"]).toBe(shown)
    }
  )

  test("a mouth curve that can't go below 0 is rejected", () => {
    const curve = faceProfile.channels["face.mouthCurve"]
    expect(() =>
      create(writing("face.mouthCurve", { ...curve, range: [0, 1] }))
    ).toThrow(/face.mouthCurve.*face profile/)
  })

  test.each(["face.nose", "ears.left", "breath"])(
    "%s, neither a profile channel nor under body.*, is rejected",
    (channel) => {
      expect(() => create(writing(channel, lid))).toThrow(channel)
    }
  )

  test.each([
    ...Object.entries({
      ...affectChannels,
      ...agentChannels,
      ...attentionChannels,
      ...reflexChannels,
    }),
    ["affect.mood", lid] as const,
  ])(
    "a behavior declaring %s is rejected: only the engine writes it",
    (channel, meta) => {
      const shared = channel.slice(0, channel.indexOf("."))
      expect(() => create(writing(channel, meta))).toThrow(
        `writer declares ${channel}, but only the engine writes ${shared}.*.`
      )
    }
  )

  test("every frame carries the shared affect, neutral for a creature with no character", () => {
    const frames = run({ behaviors: [noise] }, 1, 30)
    for (const frame of frames) {
      expect(frame.channels).toMatchObject({
        "affect.pleasantness": 0,
        "affect.energy": 0,
      })
    }
  })

  test("a creature with no behaviors still has every shared channel, its eyes open and its first breath starting", () => {
    const [frame] = run({ behaviors: [] }, 1, 1)
    expect(frame!.channels).toEqual({
      "affect.energy": 0,
      "affect.pleasantness": 0,
      "agent.speaking": 0,
      "agent.thinking": 0,
      "agent.waiting": 0,
      "agent.working": 0,
      "attention.x": expect.any(Number),
      "attention.y": expect.any(Number),
      "reflex.blink": 0,
      "reflex.breath": -1,
    })
  })
})

describe("what behaviors read", () => {
  const creature = (probes: Behavior[]): Creature => ({
    behaviors: probes,
    character: {
      baseline: { pleasantness: 0.3, energy: -0.2 },
      expressiveness: 1,
    },
    appraisal: { "tool.failed": { pleasantness: -0.5, energy: 0.5 } },
  })
  function probe(name: string, seen: Affect[][]): Behavior<null> {
    return {
      name,
      channels: {},
      init: () => null,
      step: (state, { affect }) => {
        seen.at(-1)!.push(affect)
        return { state, values: {} }
      },
    }
  }
  function watch() {
    const seen: Affect[][] = []
    const subject = creature([probe("a", seen), probe("b", seen)])
    let state = createState(subject, { seed: 1, tickHz: 60 })
    const frames = []
    for (let tick = 0; tick < 120; tick++) {
      seen.push([])
      const events =
        tick === 10 ? [{ type: "tool.failed" as const, id: "t1" }] : []
      const next = step(subject, state, {
        events,
        intents: [],
        shown: [],
        skippedTicks: 0,
      })
      frames.push(next.frame)
      state = next.state
    }
    return { seen, frames }
  }

  test("the first tick reads the initial shown affect: the baseline", () => {
    const { seen } = watch()
    expect(seen[0]![0]).toEqual({ pleasantness: 0.3, energy: -0.2 })
  })

  test("every later tick reads what the previous frame showed", () => {
    const { seen, frames } = watch()
    const moved = frames.some(
      (frame) => frame.channels["affect.pleasantness"] !== 0.3
    )
    expect(moved).toBe(true)
    for (let tick = 1; tick < frames.length; tick++) {
      const shown = frames[tick - 1]!.channels
      expect(seen[tick]![0]).toEqual({
        pleasantness: shown["affect.pleasantness"],
        energy: shown["affect.energy"],
      })
    }
  })

  test("every behavior reads the same frozen object", () => {
    for (const [a, b] of watch().seen) {
      expect(a).toBeDefined()
      expect(a).toBe(b)
      expect(Object.isFrozen(a)).toBe(true)
    }
  })
})

describe("work", () => {
  const firstWork = (behaviors: Behavior[]) =>
    step({ behaviors }, createState({ behaviors }, { seed: 1, tickHz: 60 }))
      .work

  test("grows by the same amount with every proposal the mixer combines", () => {
    const shared = (name: string): Behavior<null> => ({
      name,
      channels: { "body.shared": noise.channels["body.noise"]! },
      init: () => null,
      step: (state) => ({ state, values: { "body.shared": 0.1 } }),
    })
    const one = firstWork([shared("a")])
    const two = firstWork([shared("a"), shared("b")])
    const three = firstWork([shared("a"), shared("b"), shared("c")])
    expect(two).toBeGreaterThan(one)
    expect(three - two).toBe(two - one)
  })
})

describe("an interrupt", () => {
  const creature: Creature = {
    behaviors: [noise],
    appraisal: { "tool.failed": { pleasantness: -0.4, energy: 0.3 } },
    intents: { feel: ["curious"] },
  }
  const states = (cut: Readonly<Record<number, true>>) => {
    let state = createState(creature, { seed: 1, tickHz: 60 })
    const all = []
    for (let tick = 0; tick < 300; tick++) {
      const next = step(creature, state, {
        events: tick === 10 ? [{ type: "tool.failed", id: "t1" }] : [],
        intents:
          tick === 20
            ? [{ verb: "feel", emotion: "curious", level: "clearly" }]
            : [],
        shown: [],
        skippedTicks: 0,
        ...(cut[tick] ? { interrupted: true } : {}),
      })
      all.push(next)
      state = next.state
    }
    return all
  }

  test("leaves the mood, memory and frames as they were", () => {
    const plain = states({})
    const cut = states({ 10: true, 30: true, 200: true })
    expect(cut.map(({ state }) => [state.affect, state.memory])).toEqual(
      plain.map(({ state }) => [state.affect, state.memory])
    )
    expect(cut.map(({ frame }) => frame)).toEqual(
      plain.map(({ frame }) => frame)
    )
  })
})
