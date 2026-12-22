import { describe, expect, test } from "vitest"
import {
  createState,
  step,
  type Creature,
  type EngineState,
  type LifecycleEvent,
  type Moments,
} from "../src/index.ts"
import { memoryDefaults, stepMemory } from "../src/moments.ts"
import { noWork, stepWork } from "../src/work.ts"

const tickHz = 60
const at = (seconds: number) => Math.round(seconds * tickHz)
const factTicks = at(20)

const failed = (id: string): LifecycleEvent => ({ type: "tool.failed", id })
const started = (id: string): LifecycleEvent => ({ type: "tool.started", id })
const succeeded = (id: string): LifecycleEvent => ({
  type: "tool.succeeded",
  id,
})
/** A tool that starts and succeeds at once. */
const succeeds = (id: string): LifecycleEvent[] => [started(id), succeeded(id)]
const sessionStart: LifecycleEvent = { type: "session.start" }

const failingRepeatedly = {
  on: "tool.failed",
  counts: "tool.failed",
  atLeast: 3,
  cooldownMs: 40_000,
} as const
const recovered = {
  on: "tool.succeeded",
  counts: "tool.failed",
  atLeast: 1,
  cooldownMs: 20_000,
  releases: true,
} as const

const creatureWith = (moments: Moments): Creature => ({
  behaviors: [],
  appraisal: { "tool.failed": { pleasantness: -0.3 } },
  moments,
})

/** A moment that fires on a second failure, and cools down for one tick. */
const pair = creatureWith({
  pair: { on: "tool.failed", counts: "tool.failed", atLeast: 2, cooldownMs: 1 },
})
const demoLike = creatureWith({ failingRepeatedly, recovered })

interface Step {
  readonly events?: readonly LifecycleEvent[]
  readonly skippedTicks?: number
}

/** Steps through `steps` and returns each state after it. */
function run(creature: Creature, steps: readonly Step[]): EngineState[] {
  let state = createState(creature, { seed: 1, tickHz })
  return steps.map(({ events = [], skippedTicks = 0 }) => {
    state = step(creature, state, {
      events,
      intents: [],
      shown: [],
      skippedTicks,
    }).state
    return state
  })
}

/** `count` steps, with `events` at their step index. */
const ticks = (
  count: number,
  events: Readonly<Record<number, readonly LifecycleEvent[]>>
): Step[] =>
  Array.from({ length: count }, (_, i) => ({ events: events[i] ?? [] }))

/** Each moment fact that appears, with the step it appears at. */
function fired(states: readonly EngineState[]): [number, string][] {
  const out: [number, string][] = []
  states.forEach((state, i) => {
    const before = i > 0 ? states[i - 1]!.memory : []
    for (const fact of state.memory) {
      if (fact.key.kind === "moment" && !before.includes(fact)) {
        out.push([i, fact.key.name])
      }
    }
  })
  return out
}

describe("a fact", () => {
  test("of a start is kept, first, when the same start comes again, and fires nothing again", () => {
    const onStart = creatureWith({
      begun: {
        on: "tool.started",
        counts: "tool.started",
        atLeast: 1,
        cooldownMs: 1,
      },
    })
    const states = run(
      onStart,
      ticks(3, { 0: [started("a")], 2: [started("a")] })
    )
    expect(fired(states)).toEqual([[0, "begun"]])
    const facts = (state: EngineState) =>
      state.memory.filter(({ key }) => key.kind === "event")
    expect(facts(states[2]!)).toEqual(facts(states[0]!))
  })

  test("counts on the tick before its expiry", () => {
    const states = run(
      pair,
      ticks(factTicks, { 0: [failed("t1")], [factTicks - 1]: [failed("t2")] })
    )
    expect(fired(states)).toEqual([[factTicks - 1, "pair"]])
  })

  test("is gone at its expiry tick", () => {
    const states = run(
      pair,
      ticks(factTicks + 1, { 0: [failed("t1")], [factTicks]: [failed("t2")] })
    )
    expect(fired(states)).toEqual([])
    expect(states[factTicks - 1]!.memory).toHaveLength(1)
    expect(states[factTicks]!.memory).toEqual([
      expect.objectContaining({ cause: "t2" }),
    ])
  })

  test("counts on the tick before its expiry after a skipped gap", () => {
    const states = run(pair, [
      { events: [failed("t1")] },
      { skippedTicks: factTicks - 3 },
      { events: [failed("t2")] },
    ])
    expect(states[2]!.lived).toBe(factTicks)
    expect(fired(states)).toEqual([[2, "pair"]])
  })

  test("expires inside a skipped gap", () => {
    const states = run(pair, [
      { events: [failed("t1")] },
      { skippedTicks: factTicks },
      { events: [failed("t2")] },
    ])
    expect(states[1]!.memory).toEqual([])
    expect(fired(states)).toEqual([])
  })

  test("is gone after a skipped gap far past its expiry, in one step", () => {
    const states = run(pair, [
      { events: [failed("t1")] },
      { skippedTicks: 1_000_000 },
    ])
    expect(states[0]!.memory).toHaveLength(1)
    expect(states[1]!.memory).toEqual([])
  })

  test("is written only for an event type a moment counts", () => {
    const states = run(pair, [{ events: [started("t1"), ...succeeds("t1")] }])
    expect(states[0]!.memory).toEqual([])
  })

  test("is forgotten at session.start", () => {
    const states = run(pair, [
      { events: [failed("t1")] },
      { events: [sessionStart] },
      { events: [failed("t2")] },
    ])
    expect(states[1]!.memory).toEqual([])
    expect(fired(states)).toEqual([])
  })
})

describe("a moment's fact that it fired recently", () => {
  const quick = creatureWith({ recovered: { ...recovered, cooldownMs: 0 } })
  const recoveredFacts = (state: EngineState) =>
    state.memory.filter(
      ({ key }) => key.kind === "moment" && key.name === "recovered"
    )

  test("outlives a cooldown of 0 until its own expiry", () => {
    const states = run(
      quick,
      ticks(factTicks + 2, { 0: [failed("t1")], 1: [...succeeds("t2")] })
    )
    expect(fired(states)).toEqual([[1, "recovered"]])
    expect(recoveredFacts(states[factTicks]!)).toHaveLength(1)
    expect(recoveredFacts(states[factTicks + 1]!)).toEqual([])
  })

  test("leaves the cooldown to gate firing: one tick for a cooldown of 0", () => {
    const states = run(
      quick,
      ticks(3, {
        0: [failed("t1")],
        1: [...succeeds("t2"), failed("t3"), ...succeeds("t4")],
        2: [...succeeds("t5")],
      })
    )
    expect(fired(states)).toEqual([
      [1, "recovered"],
      [2, "recovered"],
    ])
  })

  test("is replaced when the moment fires again", () => {
    const states = run(
      quick,
      ticks(3, {
        0: [failed("t1")],
        1: [...succeeds("t2"), failed("t3")],
        2: [...succeeds("t4")],
      })
    )
    expect(recoveredFacts(states[2]!)).toEqual([
      expect.objectContaining({ cause: "t4", until: 2 + factTicks }),
    ])
  })
})

describe("on the tick after a skipped gap", () => {
  test("events move the affect but write no fact, so they fire nothing", () => {
    const states = run(pair, [
      { events: [failed("t1")] },
      { events: [failed("t2")], skippedTicks: 5 },
    ])
    expect(fired(states)).toEqual([])
    expect(states[1]!.memory).toEqual([
      expect.objectContaining({ cause: "t1" }),
    ])
    expect(states[1]!.affect.impulses).toHaveLength(2)
  })

  test("a session.start still clears memory", () => {
    const states = run(pair, [
      { events: [failed("t1")] },
      { events: [sessionStart], skippedTicks: 5 },
    ])
    expect(states[1]!.memory).toEqual([])
  })
})

describe("stepMemory", () => {
  const firedBy = (events: readonly LifecycleEvent[]) =>
    stepMemory(
      [],
      { failingRepeatedly, recovered },
      stepWork(noWork, events, 0, { count: 0 }).tracked,
      false,
      0,
      tickHz,
      { count: 0 }
    ).fired

  test("returns the moments that fired, in firing order", () => {
    expect(
      firedBy([
        failed("t1"),
        ...succeeds("t2"),
        failed("t3"),
        failed("t4"),
        failed("t5"),
      ])
    ).toEqual(["recovered", "failingRepeatedly"])
  })

  test("drops the moments fired before a session.start in its tick", () => {
    expect(firedBy([failed("t1"), ...succeeds("t2"), sessionStart])).toEqual([])
    expect(
      firedBy([failed("t1"), sessionStart, failed("t3"), ...succeeds("t4")])
    ).toEqual(["recovered"])
  })
})

describe("a threshold", () => {
  const failures = (count: number) =>
    run(
      demoLike,
      ticks(
        at(count + 1),
        Object.fromEntries(
          Array.from({ length: count }, (_, i) => [at(i), [failed(`t${i}`)]])
        )
      )
    )

  test("just below, fires nothing", () => {
    expect(fired(failures(2))).toEqual([])
  })

  test("at it, fires on the event that reaches it", () => {
    expect(fired(failures(3))).toEqual([[at(2), "failingRepeatedly"]])
  })

  test("just above and far above, within the cooldown, fires once", () => {
    expect(fired(failures(4))).toEqual([[at(2), "failingRepeatedly"]])
    expect(fired(failures(15))).toEqual([[at(2), "failingRepeatedly"]])
  })

  const cooldownTicks = at(40)
  const every5s = (last: number) =>
    Object.fromEntries([
      ...Array.from({ length: 10 }, (_, i) => [at(5 * i), [failed(`t${i}`)]]),
      [last, [failed("last")]],
    ])

  test("doesn't fire again on the tick before its cooldown ends", () => {
    const firstFired = at(10)
    const last = firstFired + cooldownTicks - 1
    const states = run(demoLike, ticks(last + 1, every5s(last)))
    expect(fired(states)).toEqual([[firstFired, "failingRepeatedly"]])
  })

  test("fires again on the tick its cooldown ends", () => {
    const firstFired = at(10)
    const last = firstFired + cooldownTicks
    const states = run(demoLike, ticks(last + 1, every5s(last)))
    expect(fired(states)).toEqual([
      [firstFired, "failingRepeatedly"],
      [last, "failingRepeatedly"],
    ])
  })
})

describe("a moment that releases", () => {
  test("forgets what it counted, so a success resets the streak", () => {
    const states = run(
      demoLike,
      ticks(at(4), {
        [at(0)]: [failed("t1")],
        [at(1)]: [failed("t2")],
        [at(2)]: [...succeeds("t3")],
        [at(3)]: [failed("t4")],
      })
    )
    expect(fired(states)).toEqual([[at(2), "recovered"]])
  })

  test("doesn't fire with no failure to recover from", () => {
    const states = run(demoLike, [{ events: [...succeeds("t1")] }])
    expect(fired(states)).toEqual([])
  })

  test("doesn't fire on a tool that only returned, which releases no failure", () => {
    const returned: LifecycleEvent = { type: "tool.ended", id: "t2" }
    const states = run(
      demoLike,
      ticks(at(2), {
        0: [failed("t1")],
        [at(1)]: [started("t2"), returned],
      })
    )
    expect(fired(states)).toEqual([])
    expect(states.at(-1)!.memory).toEqual(states[0]!.memory)
    expect(states.at(-1)!.affect.impulses).toEqual(states[0]!.affect.impulses)
  })

  const failureImpulses = (state: EngineState) =>
    state.affect.impulses.filter((impulse) => impulse.pleasantness < 0)

  test("lets the failure's impulse fall over 1 s, not at once", () => {
    const released = at(5)
    const states = run(
      demoLike,
      ticks(released + at(1) + 1, {
        0: [failed("t1")],
        [released]: [...succeeds("t2")],
      })
    )
    expect(failureImpulses(states[released]!)).toHaveLength(1)
    expect(failureImpulses(states[released + at(1) - 1]!)).toHaveLength(1)
    expect(failureImpulses(states[released + at(1)]!)).toEqual([])
  })

  test("leaves the failure's impulse to its own fall without it", () => {
    const states = run(
      creatureWith({ failingRepeatedly }),
      ticks(at(7), { 0: [failed("t1")], [at(5)]: [...succeeds("t2")] })
    )
    expect(failureImpulses(states[at(7) - 1]!)).toHaveLength(1)
  })

  test("releases a failure's impulse, not its start's with the same id", () => {
    const appraised: Creature = {
      ...creatureWith({ recovered }),
      appraisal: {
        "tool.started": { energy: 0.2 },
        "tool.failed": { pleasantness: -0.3 },
      },
    }
    const states = run(
      appraised,
      ticks(at(2) + 1, {
        0: [started("t1"), failed("t1")],
        [at(1)]: [...succeeds("t2")],
      })
    )
    expect(states[at(2)]!.affect.impulses.map(({ cause }) => cause)).toEqual([
      { type: "tool.started", id: "t1" },
      { type: "tool.started", id: "t2" },
    ])
  })

  test("releases nothing across a session.start in the same tick", () => {
    const states = run(creatureWith({ recovered }), [
      { events: [failed("t1")] },
      { events: [...succeeds("t2"), sessionStart, failed("t1")] },
    ])
    expect(states[1]!.affect.impulses).toEqual([
      expect.not.objectContaining({ releasedAt: expect.anything() }),
    ])
  })

  test("releases only the failures it remembers", () => {
    const states = run(
      creatureWith({ recovered }),
      ticks(at(3), {
        0: [failed("t1")],
        [at(1)]: [...succeeds("t2"), failed("t3")],
      })
    )
    expect(failureImpulses(states[at(3) - 1]!)).toEqual([
      expect.objectContaining({ cause: { type: "tool.failed", id: "t3" } }),
    ])
  })
})

describe("by agent", () => {
  const of = (agent: string, events: readonly LifecycleEvent[]) =>
    events.map((event) => ({ ...event, agent }) as LifecycleEvent)

  test("a moment counts only the facts of its event's agent", () => {
    const states = run(
      demoLike,
      ticks(at(5), {
        [at(0)]: [failed("t1")],
        [at(1)]: of("a1", [failed("t2")]),
        [at(2)]: [failed("t3")],
        [at(3)]: of("a1", [failed("t4")]),
        [at(4)]: [failed("t5")],
      })
    )
    expect(fired(states)).toEqual([[at(4), "failingRepeatedly"]])
  })

  test("another agent's success releases nothing", () => {
    const states = run(
      demoLike,
      ticks(at(3), {
        [at(0)]: [failed("t1")],
        [at(1)]: of("a1", succeeds("t2")),
      })
    )
    expect(fired(states)).toEqual([])
    expect(states[at(3) - 1]!.memory).toEqual([
      expect.objectContaining({ key: { kind: "event", name: "tool.failed" } }),
    ])
  })

  test("a release ends only its own agent's impulse with the same id", () => {
    const states = run(
      creatureWith({ recovered }),
      ticks(at(4), {
        0: [failed("t1")],
        [at(1)]: of("a1", [failed("t1")]),
        [at(2)]: succeeds("t2"),
      })
    )
    expect(
      states[at(4) - 1]!.affect.impulses.map(({ cause }) => cause)
    ).toEqual([{ type: "tool.failed", agent: "a1", id: "t1" }])
  })

  test("a fact replaces the one with the same type, agent and id", () => {
    const states = run(
      pair,
      ticks(3, {
        0: [failed("t1")],
        1: [failed("t1")],
        2: of("a1", [failed("t1")]),
      })
    )
    expect(fired(states)).toEqual([])
    expect(states[1]!.memory).toEqual([
      expect.objectContaining({ cause: "t1", until: 1 + factTicks }),
    ])
    expect(states[2]!.memory).toHaveLength(2)
  })
})

describe("a release", () => {
  test("ends only the failures that arrived before the succeeding tool started", () => {
    const states = run(
      demoLike,
      ticks(at(3), {
        [at(0)]: [started("t2")],
        [at(1)]: [failed("t1"), succeeded("t2")],
        [at(2)]: succeeds("t3"),
      })
    )
    expect(fired(states)).toEqual([[at(2), "recovered"]])
  })

  test.each([
    ["after", [failed("t1"), started("t2")], true],
    ["before", [started("t2"), failed("t1")], false],
  ] as const)(
    "on one tick, counts a failure that came %s the tool's start in the tick's order",
    (_, first, fires) => {
      const states = run(demoLike, [
        { events: first },
        { events: [succeeded("t2")] },
      ])
      expect(fired(states)).toEqual(fires ? [[1, "recovered"]] : [])
    }
  )

  test("ends nothing when the success has no open start", () => {
    const states = run(
      demoLike,
      ticks(2, { 0: [failed("t1")], 1: [succeeded("t2")] })
    )
    expect(fired(states)).toEqual([])
    expect(states[1]!.memory).toHaveLength(1)
  })

  test("ends nothing on a wake tick, even with the tool's start open", () => {
    const states = run(demoLike, [
      { events: [failed("t1"), started("t2")] },
      { events: [succeeded("t2")], skippedTicks: 5 },
    ])
    expect(fired(states)).toEqual([])
    expect(states[1]!.memory).toHaveLength(1)
  })
})

test("moments fired by one event apply in name order, however declared", () => {
  const forgets = {
    on: "tool.succeeded",
    counts: "tool.failed",
    atLeast: 1,
    cooldownMs: 1,
    releases: true,
  } as const
  const counts = {
    on: "tool.succeeded",
    counts: "tool.failed",
    atLeast: 1,
    cooldownMs: 1,
  } as const
  const log = ticks(2, { 0: [failed("t1")], 1: [...succeeds("t2")] })
  const ab = run(creatureWith({ a: forgets, b: counts }), log)
  const ba = run(creatureWith({ b: counts, a: forgets }), log)
  expect(fired(ab)).toEqual([[1, "a"]])
  expect(ba).toEqual(ab)
})

describe("createState", () => {
  const withMoment = (change: object): Creature =>
    creatureWith({ pair: { ...pair.moments!.pair!, ...change } })

  test.each([0, 1.5, -1, Number.NaN])("rejects atLeast %d", (atLeast) => {
    expect(() =>
      createState(withMoment({ atLeast }), { seed: 1, tickHz })
    ).toThrow(RangeError)
  })

  test.each([-1, Number.POSITIVE_INFINITY, Number.NaN])(
    "rejects a cooldown of %d ms",
    (cooldownMs) => {
      expect(() =>
        createState(withMoment({ cooldownMs }), { seed: 1, tickHz })
      ).toThrow(RangeError)
    }
  )
})

test("memory keeps its newest facts of events up to the cap, and every other fact", () => {
  const creature = creatureWith({
    first: {
      on: "tool.failed",
      counts: "tool.failed",
      atLeast: 1,
      cooldownMs: 60_000,
    },
    never: {
      on: "tool.failed",
      counts: "tool.failed",
      atLeast: 1000,
      cooldownMs: 0,
    },
  })
  const count = memoryDefaults.maxFacts + 6
  const states = run(
    creature,
    Array.from({ length: count }, (_, i) => ({ events: [failed(`f${i}`)] }))
  )
  const { memory } = states.at(-1)!
  const events = memory.filter(({ key }) => key.kind === "event")
  expect(events).toHaveLength(memoryDefaults.maxFacts)
  expect(events[0]!.cause).toBe(`f${count - memoryDefaults.maxFacts}`)
  expect(
    memory.map(({ key }) => key.kind).filter((kind) => kind !== "event")
  ).toEqual(["moment", "cooldown"])
})
