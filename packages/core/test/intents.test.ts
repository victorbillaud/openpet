import type { Frame } from "@openpet/contract"
import { describe, expect, test } from "vitest"
import {
  createState,
  step,
  type Character,
  type Creature,
  type Emotion,
  type EngineState,
  type FeelLevel,
  type Intent,
  type LifecycleEvent,
} from "../src/index.ts"

const tickHz = 60
const at = (seconds: number) => Math.round(seconds * tickHz)
const slack = 1e-12

const feel = (emotion: Emotion, level: FeelLevel): Intent => ({
  verb: "feel",
  emotion,
  level,
})

const feeling = (character?: Character): Creature => ({
  behaviors: [],
  intents: { feel: ["pleased", "calm", "concerned"] },
  ...(character && { character }),
})

interface Moment {
  readonly events?: readonly LifecycleEvent[]
  readonly intents?: readonly Intent[]
}

interface Tick {
  readonly frame: Frame
  readonly state: EngineState
  readonly work: number
}

function run(
  creature: Creature,
  ticks: number,
  log: Readonly<Record<number, Moment>> = {}
): Tick[] {
  let state = createState(creature, { seed: 1, tickHz })
  const out: Tick[] = []
  for (let tick = 0; tick < ticks; tick++) {
    const next = step(creature, state, {
      events: log[tick]?.events ?? [],
      intents: log[tick]?.intents ?? [],
      shown: [],
      skippedTicks: 0,
    })
    state = next.state
    out.push(next)
  }
  return out
}

const pleasantness = (tick: Tick) => tick.frame.channels["affect.pleasantness"]!
const energy = (tick: Tick) => tick.frame.channels["affect.energy"]!

describe("a feel intent", () => {
  test("moves the affect by its emotion's point times its level", () => {
    const [tick] = run(feeling(), at(0.5), {
      0: { intents: [feel("calm", "strongly")] },
    }).slice(-1)
    expect(pleasantness(tick!)).toBeCloseTo(0.5 * 0.4, 12)
    expect(energy(tick!)).toBeCloseTo(-0.87 * 0.4, 12)
  })

  test("is scaled by the character's expressiveness", () => {
    const shy = feeling({
      baseline: { pleasantness: 0, energy: 0 },
      expressiveness: 0.5,
    })
    const [tick] = run(shy, at(0.5), {
      0: { intents: [feel("concerned", "clearly")] },
    }).slice(-1)
    expect(pleasantness(tick!)).toBeCloseTo(-0.1, 12)
  })

  test("holds 1 s once it has risen, then falls to nothing by 15 s", () => {
    const ticks = run(feeling(), at(16), {
      0: { intents: [feel("pleased", "clearly")] },
    })
    for (const tick of ticks.slice(at(0.4), at(1) + 1)) {
      expect(pleasantness(tick)).toBeCloseTo(0.2, 12)
    }
    expect(pleasantness(ticks[at(2)]!)).toBeLessThan(0.2)
    expect(pleasantness(ticks[at(14)]!)).toBeGreaterThan(0)
    expect(ticks[at(15)]!.state.affect.feelings).toEqual([])
    expect(pleasantness(ticks.at(-1)!)).toBe(0)
  })
})

describe("a dropped intent leaves the state as it was", () => {
  const unknownLevel = (level: string) =>
    ({ verb: "feel", emotion: "pleased", level }) as unknown as Intent

  test.each([
    ["an emotion the creature doesn't declare", feel("curious", "clearly")],
    ["an unknown level", unknownLevel("wildly")],
    ["a level named like an Object property", unknownLevel("toString")],
  ])("%s", (_, intent) => {
    const states = (log: Record<number, Moment>) =>
      run(feeling(), at(2), log).map((tick) => tick.state)
    expect(states({ 0: { intents: [intent] } })).toEqual(states({}))
  })

  test("any intent, for a creature that declares none", () => {
    const silent: Creature = { behaviors: [] }
    const states = (log: Record<number, Moment>) =>
      run(silent, at(2), log).map((tick) => tick.state)
    expect(states({ 0: { intents: [feel("pleased", "strongly")] } })).toEqual(
      states({})
    )
  })
})

describe("feels combine", () => {
  test("the same feel twice shows once, and the newer restarts its hold", () => {
    const once = run(feeling(), at(3), {
      0: { intents: [feel("pleased", "clearly")] },
    })
    const twice = run(feeling(), at(3), {
      0: { intents: [feel("pleased", "clearly")] },
      [at(0.8)]: { intents: [feel("pleased", "clearly")] },
    })
    for (const tick of twice) {
      expect(pleasantness(tick)).toBeLessThanOrEqual(0.2 + slack)
    }
    expect(pleasantness(twice[at(1.8)]!)).toBeCloseTo(0.2, 12)
    expect(pleasantness(once[at(1.8)]!)).toBeLessThan(0.199)
  })

  test("a weaker repeat doesn't lower a stronger feel", () => {
    const ticks = run(feeling(), at(1), {
      0: { intents: [feel("pleased", "strongly")] },
      [at(0.5)]: { intents: [feel("pleased", "slightly")] },
    })
    expect(pleasantness(ticks.at(-1)!)).toBeCloseTo(0.4, 12)
  })

  test("feels of the same sign show the larger, in any order", () => {
    const shown = (intents: Intent[]) =>
      run(feeling(), at(1), { 0: { intents } }).map((tick) => tick.frame)
    const both = shown([feel("pleased", "clearly"), feel("calm", "clearly")])
    expect(
      shown([feel("calm", "clearly"), feel("pleased", "clearly")])
    ).toEqual(both)
    expect(both.at(-1)!.channels["affect.pleasantness"]).toBeCloseTo(0.2, 12)
  })

  test("feels of opposite signs in one tick sum, in any order", () => {
    const shown = (intents: Intent[]) =>
      run(feeling(), at(1), { 0: { intents } }).map((tick) => tick.frame)
    const both = shown([
      feel("pleased", "clearly"),
      feel("concerned", "slightly"),
    ])
    expect(
      shown([feel("concerned", "slightly"), feel("pleased", "clearly")])
    ).toEqual(both)
    expect(both.at(-1)!.channels["affect.pleasantness"]).toBeCloseTo(0.1, 12)
  })

  test("of opposite feels, the newest wins once the rate cap has carried it", () => {
    const changed = run(feeling(), at(3), {
      0: { intents: [feel("pleased", "clearly")] },
      [at(1)]: { intents: [feel("concerned", "clearly")] },
    })
    const alone = run(feeling(), at(3), {
      [at(1)]: { intents: [feel("concerned", "clearly")] },
    })
    for (const tick of [at(2), at(2.5), at(3) - 1]) {
      expect(pleasantness(changed[tick]!)).toBeCloseTo(
        pleasantness(alone[tick]!),
        12
      )
    }
    expect(pleasantness(changed[at(2)]!)).toBeCloseTo(-0.2, 12)
  })
})

describe("session.start", () => {
  test("clears the feelings with the impulses and the mood", () => {
    const ticks = run(feeling(), at(1), {
      0: { intents: [feel("pleased", "clearly")] },
      [at(0.5)]: { events: [{ type: "session.start" }] },
    })
    expect(ticks[at(0.5) - 1]!.state.affect.feelings).toHaveLength(1)
    expect(ticks[at(0.5)]!.state.affect.feelings).toEqual([])
  })

  test("comes before an intent of the same tick", () => {
    const ticks = run(feeling(), at(1), {
      0: { intents: [feel("pleased", "clearly")] },
      [at(0.5)]: {
        events: [{ type: "session.start" }],
        intents: [feel("concerned", "clearly")],
      },
    })
    const { feelings } = ticks[at(0.5)]!.state.affect
    expect(feelings).toEqual([
      expect.objectContaining({ pleasantness: -0.2, energy: 0 }),
    ])
  })
})

describe("a skipped gap", () => {
  const creature = feeling()
  const start = step(creature, createState(creature, { seed: 1, tickHz }), {
    events: [],
    intents: [feel("pleased", "clearly")],
    shown: [],
    skippedTicks: 0,
  }).state
  const skip = (skippedTicks: number) =>
    step(creature, start, { events: [], intents: [], shown: [], skippedTicks })
  const tickThrough = (ticks: number) => {
    let state = start
    for (let i = 0; i <= ticks; i++) state = step(creature, state).state
    return state
  }

  test.each([at(0.5), at(10), at(600)])(
    "of %i ticks ages feelings as ticking through would",
    (gap) => {
      const aged = skip(gap).state
      const ticked = tickThrough(gap)
      expect(aged.lived).toBe(ticked.lived)
      expect(aged.affect.feelings).toEqual(ticked.affect.feelings)
    }
  )

  test("costs the same work however long it is", () => {
    expect(skip(at(600)).work).toBe(skip(1).work)
  })
})

test("each intent costs work, declared or not", () => {
  const workOf = (intents: readonly Intent[]) =>
    run(feeling(), 1, { 0: { intents } })[0]!.work
  const none = workOf([])
  expect(workOf([feel("curious", "clearly")])).toBeGreaterThan(none)
  expect(workOf([feel("pleased", "clearly")])).toBeGreaterThan(
    workOf([feel("curious", "clearly")])
  )
})
