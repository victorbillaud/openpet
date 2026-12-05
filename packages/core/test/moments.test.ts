import { describe, expect, test } from "vitest"
import {
  createState,
  step,
  type Creature,
  type EngineState,
  type LifecycleEvent,
  type Moments,
} from "../src/index.ts"

const tickHz = 60
const at = (seconds: number) => Math.round(seconds * tickHz)
const factTicks = at(20)

const failed = (id: string): LifecycleEvent => ({ type: "tool.failed", id })
const succeeded = (id: string): LifecycleEvent => ({
  type: "tool.succeeded",
  id,
})
const started = (id: string): LifecycleEvent => ({ type: "tool.started", id })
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
    state = step(creature, state, { events, intents: [], skippedTicks }).state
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

  test("counts on the tick before its expiry when a skipped gap leads there", () => {
    const states = run(pair, [
      { events: [failed("t1")] },
      { events: [failed("t2")], skippedTicks: factTicks - 2 },
    ])
    expect(states[1]!.lived).toBe(factTicks)
    expect(fired(states)).toEqual([[1, "pair"]])
  })

  test("expires inside a skipped gap", () => {
    const states = run(pair, [
      { events: [failed("t1")] },
      { events: [failed("t2")], skippedTicks: factTicks - 1 },
    ])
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
    const states = run(pair, [{ events: [started("t1"), succeeded("t1")] }])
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
        [at(2)]: [succeeded("t3")],
        [at(3)]: [failed("t4")],
      })
    )
    expect(fired(states)).toEqual([[at(2), "recovered"]])
  })

  test("doesn't fire with no failure to recover from", () => {
    const states = run(demoLike, [{ events: [succeeded("t1")] }])
    expect(fired(states)).toEqual([])
  })

  const failureImpulses = (state: EngineState) =>
    state.affect.impulses.filter((impulse) => impulse.pleasantness < 0)

  test("lets the failure's impulse fall over 1 s, not at once", () => {
    const released = at(5)
    const states = run(
      demoLike,
      ticks(released + at(1) + 1, {
        0: [failed("t1")],
        [released]: [succeeded("t2")],
      })
    )
    expect(failureImpulses(states[released]!)).toHaveLength(1)
    expect(failureImpulses(states[released + at(1) - 1]!)).toHaveLength(1)
    expect(failureImpulses(states[released + at(1)]!)).toEqual([])
  })

  test("leaves the failure's impulse to its own fall without it", () => {
    const states = run(
      creatureWith({ failingRepeatedly }),
      ticks(at(7), { 0: [failed("t1")], [at(5)]: [succeeded("t2")] })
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
        [at(1)]: [succeeded("t2")],
      })
    )
    expect(states[at(2)]!.affect.impulses).toEqual([
      expect.objectContaining({ cause: { type: "tool.started", id: "t1" } }),
    ])
  })

  test("releases nothing across a session.start in the same tick", () => {
    const states = run(creatureWith({ recovered }), [
      { events: [failed("t1")] },
      { events: [succeeded("t2"), sessionStart, failed("t1")] },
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
        [at(1)]: [succeeded("t2"), failed("t3")],
      })
    )
    expect(failureImpulses(states[at(3) - 1]!)).toEqual([
      expect.objectContaining({ cause: { type: "tool.failed", id: "t3" } }),
    ])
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
  const log = ticks(2, { 0: [failed("t1")], 1: [succeeded("t2")] })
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
