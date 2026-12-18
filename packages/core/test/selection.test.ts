import { describe, expect, test } from "vitest"
import {
  clipDefaults,
  createState,
  faceProfile,
  msToTicks,
  nextRandom,
  selectionDefaults,
  step,
  type Affect,
  type Behavior,
  type Clip,
  type Clips,
  type Creature,
  type EngineState,
  type Intent,
  type LifecycleEvent,
  type Pools,
} from "../src/index.ts"

const tickHz = 60
const pauseTicks = msToTicks(selectionDefaults.pauseMs, tickHz)
const pleasant: Affect = { pleasantness: 1, energy: 0 }

const failed = (id: string): LifecycleEvent => ({ type: "tool.failed", id })
const succeeded = (id: string): LifecycleEvent => ({
  type: "tool.succeeded",
  id,
})
const sessionStart: LifecycleEvent = { type: "session.start" }

const channelOf = {
  a: "face.mouthCurve",
  b: "face.mouthOpenness",
  c: "face.breath",
} as const

/** Moves its channel by 0.5 times the play's size on its first shown tick, and is back at rest on its second. */
const clipOn = (channel: string, toward: Affect = pleasant): Clip => ({
  toward,
  keys: {
    [channel]: [
      [1000 / tickHz, 0.5],
      [2000 / tickHz, 0],
    ],
  },
})

const abc: Clips = Object.fromEntries(
  Object.entries(channelOf).map(([name, channel]) => [name, clipOn(channel)])
)

const plain = (name: string): Behavior<null> => ({
  name,
  channels: {
    [`body.${name}`]: { range: [0, 1], blend: "add", interpolation: "linear" },
  },
  init: () => null,
  step: (state) => ({ state, values: { [`body.${name}`]: 0 } }),
})

const moments = {
  oops: { on: "tool.failed", counts: "tool.failed", atLeast: 1, cooldownMs: 0 },
  phew: {
    on: "tool.succeeded",
    counts: "tool.succeeded",
    atLeast: 1,
    cooldownMs: 0,
  },
} as const

const creatureWith = (
  pools: Pools,
  behaviors: readonly Behavior[] = [],
  clips: Clips = abc
): Creature => ({ behaviors, moments, clips, pools })

interface Tick {
  readonly events?: readonly LifecycleEvent[]
  readonly intents?: readonly Intent[]
  readonly skippedTicks?: number
}

function run(
  creature: Creature,
  ticks: readonly Tick[],
  seed = 1
): EngineState[] {
  let state = createState(creature, { seed, tickHz })
  return ticks.map(({ events = [], intents = [], skippedTicks = 0 }) => {
    state = step(creature, state, {
      events,
      intents,
      shown: [],
      skippedTicks,
    }).state
    return state
  })
}

const picked = (state: EngineState) =>
  state.player.play?.tick === 0 ? state.player.play.clip : undefined

/** Fires oops `count` times, each once the pause before it has ended. */
function firings(creature: Creature, count: number, seed: number) {
  const ticks: Tick[] = [{ events: [failed("t0")] }]
  for (let i = 1; i < count; i++) {
    ticks.push({ skippedTicks: pauseTicks }, { events: [failed(`t${i}`)] })
  }
  return run(creature, ticks, seed)
    .filter((_, i) => i % 2 === 0)
    .map(picked)
}

const seeds = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

describe("silence", () => {
  test("once a pool has played, it stays silent at its chance over many seeds", () => {
    const creature = creatureWith({ oops: { reactions: ["a", "b", "c"] } })
    const runs = 2000
    const second = seeds(runs).map((seed) => firings(creature, 2, seed)[1])
    const silent = second.filter((pick) => pick === undefined).length / runs
    const p = selectionDefaults.silence
    // Three standard deviations of a binomial over 2000 draws: about 0.03.
    const tolerance = 3 * Math.sqrt((p * (1 - p)) / runs)
    expect(Math.abs(silent - p)).toBeLessThanOrEqual(tolerance)
  })

  test("a pool's own chance overrides the default", () => {
    const creature = creatureWith({
      oops: { reactions: ["a", "b", "c"], silence: 0.95 },
    })
    const second = seeds(400).map((seed) => firings(creature, 2, seed)[1])
    expect(second.filter((pick) => pick !== undefined).length).toBeLessThan(40)
  })

  test("the first firing in a session always plays", () => {
    const creature = creatureWith({
      oops: { reactions: ["a", "b", "c"], silence: 0.95 },
    })
    for (const seed of seeds(200)) {
      expect(firings(creature, 1, seed)[0]).toBeDefined()
    }
  })
})

describe("the pause", () => {
  const creature = creatureWith({
    oops: { reactions: ["a"] },
    phew: { reactions: ["b"] },
  })
  /** Fires oops on lived tick 0, then phew on lived tick `at`. */
  const afterOops = (at: number) =>
    run(creature, [
      { events: [failed("t1")] },
      { skippedTicks: at - 2 },
      { events: [succeeded("t2")] },
    ])

  test("blocks a pick on the tick before it expires", () => {
    const states = afterOops(pauseTicks - 1)
    expect(picked(states[0]!)).toBe("a")
    expect(picked(states[2]!)).toBeUndefined()
    expect(states[2]!.selection.pools).not.toHaveProperty("phew")
  })

  test("lets a pick through on its expiry tick", () => {
    const states = afterOops(pauseTicks)
    expect(picked(states[2]!)).toBe("b")
  })

  test("is a reaction fact with the firing event's id", () => {
    const [state] = afterOops(pauseTicks)
    expect(state!.memory.filter(({ key }) => key.kind === "reaction")).toEqual([
      { key: { kind: "reaction", name: "a" }, cause: "t1", until: pauseTicks },
    ])
  })
})

test("at most one reaction plays per tick: the first pool by moment name", () => {
  const creature = creatureWith({
    oops: { reactions: ["a"] },
    phew: { reactions: ["b"] },
  })
  const [state] = run(creature, [{ events: [succeeded("t1"), failed("t2")] }])
  expect(picked(state!)).toBe("a")
  expect(Object.keys(state!.selection.pools)).toEqual(["oops"])
})

describe("the shuffle bag", () => {
  const plays = (reactions: readonly string[], seed: number) =>
    firings(
      creatureWith({ oops: { reactions, silence: 0.5 } }),
      120,
      seed
    ).filter((pick) => pick !== undefined)

  test("plays every reaction before repeating one, and a new bag never starts with the last one played", () => {
    for (const seed of seeds(40)) {
      const played = plays(["a", "b", "c"], seed)
      expect(played.length).toBeGreaterThan(30)
      for (let bag = 0; bag + 3 <= played.length; bag += 3) {
        expect(new Set(played.slice(bag, bag + 3)).size).toBe(3)
        if (bag > 0) expect(played[bag]).not.toBe(played[bag - 1])
      }
    }
  })

  test("of two reactions alternates", () => {
    const played = plays(["a", "b"], 3)
    played.slice(1).forEach((pick, i) => expect(pick).not.toBe(played[i]))
  })

  test("of one reaction plays it every time", () => {
    expect(new Set(plays(["a"], 3))).toEqual(new Set(["a"]))
  })
})

describe("session.start", () => {
  const creature = creatureWith({
    oops: { reactions: ["a", "b", "c"], silence: 0.95 },
  })

  test("clears the pause and starts every pool over: the next firing plays from a full bag", () => {
    for (const seed of seeds(100)) {
      const states = run(
        creature,
        [
          { events: [failed("t1")] },
          {},
          { events: [sessionStart, failed("t2")] },
        ],
        seed
      )
      const pick = picked(states[2]!)
      expect(pick).toBeDefined()
      expect(states[2]!.selection.pools).toEqual({
        oops: {
          left: ["a", "b", "c"].filter((name) => name !== pick),
          last: pick,
        },
      })
    }
  })

  test("on the tick after a skipped gap, still starts every pool over", () => {
    const states = run(creature, [
      { events: [failed("t1")] },
      { events: [sessionStart], skippedTicks: 5 },
    ])
    expect(states[1]!.selection.pools).toEqual({})
    expect(states[1]!.memory).toEqual([])
  })
})

test("events on the tick after a skipped gap fire no moment and pick nothing", () => {
  const creature = creatureWith({ oops: { reactions: ["a"] } })
  const [state] = run(creature, [{ events: [failed("t1")], skippedTicks: 5 }])
  expect(picked(state!)).toBeUndefined()
  expect(state!.selection.pools).toEqual({})
})

test("while a clip plays, selection plays nothing and no bag advances, even once session.start clears the pause", () => {
  const creature = creatureWith({ oops: { reactions: ["a"] } })
  const [first, second] = run(creature, [
    { events: [failed("t1")] },
    { events: [sessionStart, failed("t2")] },
  ])
  expect(picked(first!)).toBe("a")
  expect(second!.player.play).toEqual({ ...first!.player.play, tick: 1 })
  expect(second!.selection.pools).toEqual({})
  expect(second!.selection.seed).toBe(first!.selection.seed)
  expect(second!.memory.some(({ key }) => key.kind === "reaction")).toBe(false)
})

describe("a pick", () => {
  const creature = creatureWith({ oops: { reactions: ["a"] } })
  const frames = (log: Readonly<Record<number, Tick>>, ticks: number) => {
    let state = createState(creature, { seed: 1, tickHz })
    return Array.from({ length: ticks }, (_, i) => {
      const { events = [], intents = [] } = log[i] ?? {}
      const next = step(creature, state, {
        events,
        intents,
        shown: [],
        skippedTicks: 0,
      })
      state = next.state
      return next.frame.channels[channelOf.a]
    })
  }

  test("starts playing on the next tick", () => {
    const moving = frames({ 2: { events: [failed("t1")] } }, 6).map(
      (value) => value !== 0
    )
    expect(moving).toEqual([false, false, false, true, false, false])
  })

  test("is dropped on a wake tick, while the pause and the bag stay spent", () => {
    const creature = creatureWith({ oops: { reactions: ["a", "b"] } })
    let state = createState(creature, { seed: 1, tickHz })
    const steps: Required<Tick>[] = [
      { events: [failed("t1")], intents: [], skippedTicks: 0 },
      { events: [], intents: [], skippedTicks: 10 * tickHz },
      { events: [failed("t2")], intents: [], skippedTicks: 0 },
    ]
    const [pickedFirst, woken, later] = steps.map((input) => {
      const next = step(creature, state, { ...input, shown: [] })
      state = next.state
      return next
    })
    const pick = picked(pickedFirst!.state)!
    expect(pick).toBeDefined()
    expect(woken!.frame.channels[channelOf.a]).toBe(0)
    expect(woken!.frame.channels[channelOf.b]).toBe(0)
    expect(picked(later!.state)).toBeUndefined()
    expect(later!.state.selection.pools).toEqual({
      oops: { left: ["a", "b"].filter((name) => name !== pick), last: pick },
    })
  })
})

describe("the size", () => {
  const feeling = (expressiveness: number): Creature => ({
    ...creatureWith(
      { oops: { reactions: ["a"] }, phew: { reactions: ["b"] } },
      [],
      {
        a: clipOn(channelOf.a, pleasant),
        b: clipOn(channelOf.b, { pleasantness: -2, energy: 0 }),
      }
    ),
    character: { baseline: { pleasantness: 0, energy: 0 }, expressiveness },
    intents: { feel: ["pleased", "concerned"] },
  })
  const sizeOf = (
    creature: Creature,
    fire: LifecycleEvent,
    intents: readonly Intent[]
  ) =>
    run(creature, [
      { intents },
      ...Array.from({ length: 30 }, () => ({})),
      { events: [fire] },
    ]).at(-1)!.player.play!.size
  const pleased: Intent = {
    verb: "feel",
    emotion: "pleased",
    level: "strongly",
  }
  const clearly: Intent = { ...pleased, level: "clearly" }

  test("is 1 with nothing felt", () => {
    expect(sizeOf(feeling(1), failed("t1"), [])).toBe(1)
  })

  test("grows with a feel along the reaction and shrinks with one against it, never to nothing", () => {
    expect(sizeOf(feeling(1), failed("t1"), [clearly])).toBeCloseTo(1.125, 12)
    expect(sizeOf(feeling(1), failed("t1"), [pleased])).toBeCloseTo(1.25, 12)
    expect(sizeOf(feeling(1), succeeded("t1"), [clearly])).toBeCloseTo(
      0.875,
      12
    )
  })

  test("stays within its bounds however strong the feel", () => {
    const [smallest, largest] = clipDefaults.sizeBounds
    expect(sizeOf(feeling(3), failed("t1"), [pleased])).toBe(largest)
    expect(sizeOf(feeling(3), succeeded("t1"), [pleased])).toBe(smallest)
  })
})

describe("a clip whose channel a claim holds on the tick it would start", () => {
  /** Holds clip a's channel for `ticks` ticks, asking on tick `at`. */
  const hog = (at: number, ticks: number): Behavior<number> => ({
    name: "hog",
    channels: { [channelOf.a]: faceProfile.channels[channelOf.a] },
    claims: [channelOf.a],
    init: () => 0,
    step: (tick) => ({
      state: tick + 1,
      values: { [channelOf.a]: 0 },
      ...(tick === at ? { claim: ticks } : {}),
    }),
  })
  const creature = (pools: Pools) => creatureWith(pools, [hog(2, 10)])

  test("isn't eligible: with nothing else to play, nothing plays and nothing advances", () => {
    const fire = (at: number) =>
      run(
        creature({ oops: { reactions: ["a"] } }),
        Array.from({ length: at + 1 }, (_, i) =>
          i === at ? { events: [failed("t1")] } : {}
        )
      ).at(-1)!
    const blocked = fire(2)
    expect(picked(blocked)).toBeUndefined()
    expect(blocked.selection.pools).toEqual({})
    expect(blocked.memory.some(({ key }) => key.kind === "reaction")).toBe(
      false
    )
    expect(blocked.selection.seed).toBe(
      createState(creature({}), { seed: 1, tickHz }).selection.seed
    )
    expect(picked(fire(11))).toBeUndefined()
    expect(picked(fire(12))).toBe("a")
  })

  test("after the pool has played, draws nothing and changes nothing", () => {
    const states = run(creature({ oops: { reactions: ["a"] } }), [
      { events: [failed("t1")] },
      { skippedTicks: pauseTicks },
      { events: [failed("t2")] },
    ])
    expect(picked(states[0]!)).toBe("a")
    expect(picked(states[2]!)).toBeUndefined()
    expect(states[2]!.selection.seed).toBe(states[0]!.selection.seed)
    expect(states[2]!.selection.pools).toEqual(states[0]!.selection.pools)
  })

  test("leaves the others: the pool draws from them alone", () => {
    for (const seed of seeds(30)) {
      const [, , state] = run(
        creature({ oops: { reactions: ["a", "b"] } }),
        [{}, {}, { events: [failed("t1")] }],
        seed
      )
      expect(picked(state!)).toBe("b")
    }
  })
})

test("adding an unrelated behavior never changes the picks", () => {
  const pools = { oops: { reactions: ["a", "b", "c"] } }
  const crowded = creatureWith(pools, [plain("other")])
  for (const seed of seeds(20)) {
    expect(firings(crowded, 12, seed)).toEqual(
      firings(creatureWith(pools), 12, seed)
    )
  }
})

describe("createState rejects", () => {
  const reject = (creature: Creature) =>
    expect(() => createState(creature, { seed: 1, tickHz })).toThrow()

  test("a pool keyed by a moment the creature doesn't declare", () => {
    reject(creatureWith({ nope: { reactions: ["a"] } }))
  })

  test("a reaction that isn't one of the creature's clips", () => {
    reject(creatureWith({ oops: { reactions: ["a", "zzz"] } }))
  })

  test("a reaction that is a behavior, not a clip", () => {
    reject(creatureWith({ oops: { reactions: ["a", "d"] } }, [plain("d")]))
  })

  test("an empty pool", () => {
    reject(creatureWith({ oops: { reactions: [] } }))
  })

  test("a duplicate reaction in a pool", () => {
    reject(creatureWith({ oops: { reactions: ["a", "b", "a"] } }))
  })

  test.each([0.49, 0.96, Number.NaN])("a silence of %d", (silence) => {
    reject(creatureWith({ oops: { reactions: ["a"], silence } }))
  })

  test("a behavior named selection", () => {
    reject(creatureWith({}, [plain("selection")]))
  })

  test.each([0.5, 0.67, 0.95])("but accepts a silence of %d", (silence) => {
    expect(() =>
      createState(creatureWith({ oops: { reactions: ["a"], silence } }), {
        seed: 1,
        tickHz,
      })
    ).not.toThrow()
  })
})

test("away rolls maximum silence on the event tick, leaving unplayed bags fresh for return", () => {
  const creature = creatureWith({
    oops: { reactions: ["a", "b"], silence: 0.5 },
  })
  const input = {
    events: [failed("a")],
    intents: [],
    shown: [],
    skippedTicks: 0,
  }
  let plays = 0
  for (let seed = 0; seed < 100; seed++) {
    const state = createState(creature, { seed, tickHz })
    const away = step(creature, state, { ...input, presence: "away" }).state
    const here = step(creature, state, input).state
    expect(away.affect).toEqual(here.affect)
    const playsNow =
      nextRandom(state.selection.seed).value >=
      selectionDefaults.silenceBounds[1]
    expect(Boolean(away.player.play)).toBe(playsNow)
    if (playsNow) {
      plays++
      continue
    }
    expect(away.selection.pools).toEqual({})
    const back = step(creature, away, {
      ...input,
      presence: "unsure",
      events: [failed("b")],
    })
    expect(back.state.player.play).toBeDefined()
  }
  expect(plays).toBeGreaterThan(0)
})
