import type { Frame } from "@openpet/contract"
import { describe, expect, test } from "vitest"
import {
  createState,
  step,
  type Appraisal,
  type Character,
  type Creature,
  type EngineState,
  type LifecycleEvent,
} from "../src/index.ts"

const tickHz = 60
const at = (seconds: number) => Math.round(seconds * tickHz)
const rateCap = 1 / tickHz
const moodPerTick = 0.2 / (60 * tickHz)
const slack = 1e-12

type Dimension = "pleasantness" | "energy"

const creatureWith = (
  appraisal: Appraisal,
  character?: Character
): Creature => ({
  behaviors: [],
  appraisal,
  ...(character && { character }),
})

interface Tick {
  readonly frame: Frame
  readonly state: EngineState
  readonly work: number
}

function run(
  creature: Creature,
  ticks: number,
  events: Readonly<Record<number, readonly LifecycleEvent[]>> = {}
): Tick[] {
  let state = createState(creature, { seed: 1, tickHz })
  const out: Tick[] = []
  for (let tick = 0; tick < ticks; tick++) {
    const next = step(creature, state, {
      events: events[tick] ?? [],
      intents: [],
      shown: [],
      skippedTicks: 0,
    })
    state = next.state
    out.push(next)
  }
  return out
}

const shown = (tick: Tick, dimension: Dimension) =>
  tick.frame.channels[`affect.${dimension}`]!

/**
 * The frame without its baseline, once the rate cap has caught up: the
 * impulses while they outweigh a mood of the same sign, then the mood.
 */
const offset = (tick: Tick, dimension: Dimension, baseline = 0) =>
  shown(tick, dimension) - baseline
const mood = (tick: Tick, dimension: Dimension) =>
  tick.state.affect.mood[dimension]

const failed = (id: string): LifecycleEvent => ({ type: "tool.failed", id })
const requested = (id: string): LifecycleEvent => ({
  type: "approval.requested",
  id,
})
const resolved = (id: string): LifecycleEvent => ({
  type: "approval.granted",
  id,
})

const turnStarted = (id: string): LifecycleEvent => ({
  type: "turn.started",
  id,
})
const turnEnded = (id: string): LifecycleEvent => ({ type: "turn.ended", id })

const toolStarted = (id: string): LifecycleEvent => ({
  type: "tool.started",
  id,
})
/** One impulse a second, none of them held, so the mood follows them. */
const busy = { "tool.started": { energy: 1, recoveryMs: 0 } } as const
const busyFor = (seconds: number) =>
  Object.fromEntries(
    Array.from({ length: seconds }, (_, i) => [at(i), [toolStarted(`t${i}`)]])
  )

const failing = creatureWith({ "tool.failed": { pleasantness: -0.2 } })
const waiting = creatureWith({
  "approval.requested": { energy: 0.3, holdsUntil: ["approval.granted"] },
})

describe("the impulses", () => {
  const ticks = run(failing, at(16), { 0: [failed("t1")] })
  const steps = (dimension: Dimension, of: Tick[]) =>
    of
      .slice(1)
      .map((tick, i) => shown(tick, dimension) - shown(of[i]!, dimension))

  test("eases in: a lone impulse's first frame moves less than a later one", () => {
    const moves = steps("pleasantness", ticks.slice(0, at(0.25) + 1))
    expect(Math.abs(moves[0]!)).toBeLessThan(Math.abs(moves[7]!))
  })

  test("a hold starts with no velocity jump of more than one rate-cap step", () => {
    const held = run(waiting, at(2), { 0: [requested("a")] })
    const moves = [0, ...steps("energy", held)]
    moves.slice(1).forEach((move, i) => {
      expect(Math.abs(move - moves[i]!)).toBeLessThanOrEqual(rateCap + slack)
    })
  })

  test("holds an impulse for 1 s once it has risen", () => {
    for (const tick of ticks.slice(at(0.4), at(1) + 1)) {
      expect(offset(tick, "pleasantness")).toBeCloseTo(-0.2, 12)
    }
  })

  test("then eases back to baseline, which it reaches at 15 s", () => {
    const falling = ticks
      .slice(at(1), at(15))
      .map((t) => offset(t, "pleasantness"))
    falling.slice(1).forEach((value, i) => {
      expect(value).toBeGreaterThan(falling[i]!)
    })
    expect(falling.at(-1)).toBeLessThan(0)
    expect(offset(ticks[at(15)]!, "pleasantness")).toBeCloseTo(
      mood(ticks[at(15)]!, "pleasantness"),
      12
    )
  })

  test("is scaled by the character's expressiveness", () => {
    const shy = creatureWith(
      { "tool.failed": { pleasantness: -0.2 } },
      { baseline: { pleasantness: 0, energy: 0 }, expressiveness: 0.5 }
    )
    const [tick] = run(shy, at(0.5), { 0: [failed("t1")] }).slice(-1)
    expect(offset(tick!, "pleasantness")).toBeCloseTo(-0.1, 12)
  })

  test("sums live impulses and clamps the sum to ±1", () => {
    const strong = creatureWith({ "tool.failed": { pleasantness: -0.6 } })
    const ticks = run(strong, at(5), {
      0: [failed("t1")],
      [at(1) - 1]: [failed("t2")],
    })
    expect(ticks.at(-1)!.state.affect.impulses).toHaveLength(2)
    const low = Math.min(...ticks.map((t) => shown(t, "pleasantness")))
    expect(low).toBeGreaterThanOrEqual(-1)
    expect(low).toBeCloseTo(-1, 12)
  })
})

describe("repeats", () => {
  const twice = (gap: number, recoveryMs?: number) => {
    const creature = creatureWith({
      "tool.failed": { pleasantness: -0.2, ...(recoveryMs && { recoveryMs }) },
    })
    const ticks = run(creature, gap + at(0.5), {
      0: [failed("t1")],
      [gap]: [failed("t2")],
    })
    return offset(ticks.at(-1)!, "pleasantness")
  }

  test("a repeat within the recovery time counts for its share of it", () => {
    expect(twice(at(0.5))).toBeCloseTo(-0.3, 12)
  })

  test("a repeat after the recovery time counts in full", () => {
    expect(twice(at(0.5), 500)).toBeCloseTo(-0.4, 12)
  })

  test("a repeat in the same tick counts for nothing", () => {
    const ticks = run(failing, at(0.5), { 0: [failed("t1"), failed("t2")] })
    expect(offset(ticks.at(-1)!, "pleasantness")).toBeCloseTo(-0.2, 12)
  })
})

describe("holds", () => {
  test("an impulse holds until its end event arrives, then falls", () => {
    const ticks = run(waiting, at(80), {
      0: [requested("a")],
      [at(60)]: [resolved("a")],
    })
    expect(offset(ticks[at(59)]!, "energy")).toBeCloseTo(0.3, 12)
    expect(offset(ticks[at(60) + 1]!, "energy")).toBeLessThan(0.3)
    expect(offset(ticks[at(74)]!, "energy")).toBeCloseTo(
      mood(ticks[at(74)]!, "energy"),
      12
    )
  })

  test("an impulse with no end event holds for 2 min, then falls", () => {
    const ticks = run(waiting, at(140), { 0: [requested("a")] })
    expect(offset(ticks[at(120)]!, "energy")).toBeCloseTo(0.3, 12)
    expect(offset(ticks[at(120) + 1]!, "energy")).toBeLessThan(0.3)
    expect(offset(ticks[at(134)]!, "energy")).toBeCloseTo(
      mood(ticks[at(134)]!, "energy"),
      12
    )
  })

  test("a turn holds until the end of that turn, then falls", () => {
    const working = creatureWith({
      "turn.started": { energy: 0.15, holdsUntil: ["turn.ended"] },
    })
    const ticks = run(working, at(80), {
      0: [turnStarted("turn1")],
      [at(30)]: [turnEnded("turn2")],
      [at(60)]: [turnEnded("turn1")],
    })
    expect(offset(ticks[at(59)]!, "energy")).toBeCloseTo(0.15, 12)
    expect(offset(ticks[at(60) + 1]!, "energy")).toBeLessThan(0.15)
    expect(offset(ticks[at(74)]!, "energy")).toBeCloseTo(
      mood(ticks[at(74)]!, "energy"),
      12
    )
  })

  test("a held turn leaves the mood, so energy falls with the turn's end", () => {
    const working = creatureWith({
      "turn.started": { energy: 0.15, holdsUntil: ["turn.ended"] },
      "turn.ended": { energy: -0.1 },
    })
    const end = at(60)
    const ticks = run(working, end + at(21), {
      0: [turnStarted("turn1")],
      [end]: [turnEnded("turn1")],
    })
    expect(mood(ticks[end - 1]!, "energy")).toBe(0)
    expect(shown(ticks[end + at(2)]!, "energy")).toBeLessThan(0.08)
    expect(Math.abs(shown(ticks[end + at(20)]!, "energy"))).toBeLessThan(0.01)
  })

  test.each([10_000, 300_000])(
    "a holdCapMs of %d ms replaces the 2 min cap",
    (holdCapMs) => {
      const capped = creatureWith({
        "approval.requested": {
          energy: 0.3,
          holdsUntil: ["approval.granted"],
          holdCapMs,
        },
      })
      const cap = at(holdCapMs / 1000)
      const ticks = run(capped, cap + at(2), { 0: [requested("a")] })
      expect(offset(ticks[cap]!, "energy")).toBeCloseTo(0.3, 12)
      expect(offset(ticks[cap + 1]!, "energy")).toBeLessThan(0.3)
    }
  )

  test("an end event releases only the impulse with its id", () => {
    const ticks = run(waiting, at(80), {
      0: [requested("a"), requested("b")],
      [at(2)]: [requested("b")],
      [at(60)]: [resolved("b")],
    })
    expect(ticks.at(-1)!.state.affect.impulses).toHaveLength(1)
    expect(ticks.at(-1)!.state.affect.impulses[0]!.hold?.id).toBe("a")
  })

  test("an end event with no matching start releases nothing, and its own entry still applies", () => {
    const pleased = creatureWith({
      "approval.requested": { energy: 0.3, holdsUntil: ["approval.granted"] },
      "approval.granted": { pleasantness: 0.1 },
    })
    const ticks = run(pleased, at(4), {
      0: [requested("a")],
      [at(2)]: [resolved("x")],
    })
    const { impulses } = ticks.at(-1)!.state.affect
    expect(impulses.map((impulse) => impulse.hold?.id)).toEqual([
      "a",
      undefined,
    ])
    expect(impulses[1]!.pleasantness).toBe(0.1)
    expect(impulses[0]!.fallsFrom).toBe(
      ticks[0]!.state.affect.impulses[0]!.fallsFrom
    )
  })
})

describe("events that do nothing", () => {
  /** Attention and the open work follow turns whatever the appraisal, so they are left out. */
  const seen = (ticks: Tick[]) =>
    ticks.map(({ frame, state }) => ({
      frame,
      state: { ...state, attention: undefined, work: undefined },
    }))
  const quiet = seen(run(waiting, at(20)))

  test("an event type with no appraisal entry", () => {
    const ticks = run(waiting, at(20), {
      0: [turnStarted("turn1"), { type: "tool.started", id: "t1" }],
      [at(3)]: [{ type: "tool.failed", id: "t1" }],
    })
    expect(seen(ticks)).toEqual(quiet)
  })

  test("an event type named like an Object property", () => {
    const ticks = run(waiting, at(20), {
      0: [{ type: "constructor" } as unknown as LifecycleEvent],
    })
    expect(seen(ticks)).toEqual(quiet)
  })

  test("an end event with no matching start", () => {
    expect(seen(run(waiting, at(20), { 0: [resolved("x")] }))).toEqual(quiet)
    const held = run(waiting, at(20), { 0: [requested("a")] })
    const otherId = run(waiting, at(20), {
      0: [requested("a")],
      [at(3)]: [resolved("b"), { type: "tool.succeeded", id: "a" }],
    })
    expect(seen(otherId)).toEqual(seen(held))
  })
})

describe("the mood", () => {
  const ticks = run(creatureWith(busy), at(9 * 60), busyFor(120))
  const mood = ticks.map((t) => t.state.affect.mood.energy)

  test("moves by at most 0.2 per minute", () => {
    mood.slice(1).forEach((value, i) => {
      expect(Math.abs(value - mood[i]!)).toBeLessThanOrEqual(
        moodPerTick + slack
      )
    })
    expect(mood[at(120)]).toBeCloseTo(0.4, 3)
  })

  test("drifts back to baseline within 5 min of the impulses ending", () => {
    expect(mood[at(134)]).toBeGreaterThan(0)
    expect(mood[at(134 + 5 * 60)]).toBe(0)
  })
})

describe("how the mood and the impulses combine", () => {
  test("a held impulse alone shows its size and leaves the mood", () => {
    const ticks = run(waiting, at(120), { 0: [requested("a")] })
    for (const tick of ticks) {
      expect(offset(tick, "energy")).toBeLessThanOrEqual(0.3 + slack)
      expect(mood(tick, "energy")).toBe(0)
    }
    expect(offset(ticks.at(-1)!, "energy")).toBeCloseTo(0.3, 12)
  })

  const ticks = run(
    creatureWith({ ...busy, "tool.failed": { energy: -0.3 } }),
    at(81),
    { ...busyFor(60), [at(80)]: [failed("x")] }
  )

  test("after the impulses end, the mood shows and fades at the mood rate", () => {
    const after = ticks.slice(at(75), at(80))
    for (const tick of after) {
      expect(offset(tick, "energy")).toBeCloseTo(mood(tick, "energy"), 12)
    }
    after.slice(1).forEach((tick, i) => {
      expect(mood(tick, "energy") - mood(after[i]!, "energy")).toBeCloseTo(
        -moodPerTick,
        15
      )
    })
  })

  test("a mood and impulses of opposite signs sum", () => {
    const tick = ticks[at(80.5)]!
    expect(mood(tick, "energy")).toBeGreaterThan(0.1)
    expect(offset(tick, "energy")).toBeCloseTo(mood(tick, "energy") - 0.3, 12)
  })
})

describe("the shown affect", () => {
  test("starts at the character's baseline", () => {
    const calm = creatureWith(
      {},
      { baseline: { pleasantness: 0.1, energy: -0.2 }, expressiveness: 1 }
    )
    const [first] = run(calm, 1)
    expect(first!.frame.channels).toEqual({
      "affect.energy": -0.2,
      "affect.pleasantness": 0.1,
    })
  })

  test.each([
    ["a baseline above 1", { pleasantness: 1.5, energy: 0 }, 1],
    ["a baseline below -1", { pleasantness: 0, energy: -2 }, 1],
    ["a baseline that isn't a number", { pleasantness: NaN, energy: 0 }, 1],
    ["a negative expressiveness", { pleasantness: 0, energy: 0 }, -1],
    ["an infinite expressiveness", { pleasantness: 0, energy: 0 }, Infinity],
  ])("rejects a character with %s", (_, baseline, expressiveness) => {
    const creature = creatureWith({}, { baseline, expressiveness })
    expect(() => createState(creature, { seed: 1, tickHz })).toThrow(RangeError)
  })

  test("never changes by more than 1.0 per second", () => {
    const jumpy = creatureWith({
      "turn.started": { energy: 1, pleasantness: -1 },
    })
    const ticks = run(jumpy, at(20), { 0: [turnStarted("turn1")] })
    for (const dimension of ["energy", "pleasantness"] as const) {
      const values = ticks.map((t) => shown(t, dimension))
      values.slice(1).forEach((value, i) => {
        expect(Math.abs(value - values[i]!)).toBeLessThanOrEqual(
          rateCap + slack
        )
      })
      const capped = values
        .slice(1)
        .filter((value, i) => Math.abs(value - values[i]!) > rateCap - slack)
      expect(capped.length).toBeGreaterThan(at(0.5))
      expect(Math.max(...values.map(Math.abs))).toBeGreaterThan(0.99)
    }
  })

  test("stays within ±1 whatever the baseline", () => {
    const bright = creatureWith(
      { "turn.started": { pleasantness: 0.5 } },
      { baseline: { pleasantness: 0.9, energy: 0 }, expressiveness: 1 }
    )
    const ticks = run(bright, at(5), { 0: [turnStarted("turn1")] })
    expect(Math.max(...ticks.map((t) => shown(t, "pleasantness")))).toBe(1)
  })
})

describe("session.start", () => {
  const ticks = run(
    creatureWith({ "tool.failed": { pleasantness: -0.5 } }),
    at(10),
    {
      0: [failed("t1")],
      [at(1.5)]: [failed("t2")],
      [at(5)]: [{ type: "session.start" }],
    }
  )
  const reset = ticks[at(5)]!

  test("clears the impulses and the mood", () => {
    expect(ticks[at(5) - 1]!.state.affect.mood.pleasantness).toBeLessThan(0)
    expect(reset.state.affect.mood.pleasantness).toBe(0)
    expect(reset.state.affect.impulses).toEqual([])
  })

  test("lets the frame ease back to baseline through the rate cap", () => {
    const values = ticks.slice(at(5) - 1).map((t) => shown(t, "pleasantness"))
    expect(values[0]).toBeLessThan(-0.5)
    values.slice(1).forEach((value, i) => {
      expect(value - values[i]!).toBeLessThanOrEqual(rateCap + slack)
      expect(value).toBeGreaterThanOrEqual(values[i]!)
    })
    expect(values.at(-1)).toBe(0)
  })
})

describe("a skipped gap", () => {
  const creature = creatureWith({
    "tool.failed": { pleasantness: -0.2 },
    "approval.requested": { energy: 0.3, holdsUntil: ["approval.granted"] },
  })
  const start = step(creature, createState(creature, { seed: 1, tickHz }), {
    events: [requested("a"), failed("t1")],
    intents: [],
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

  test.each([at(0.5), at(10), at(60), at(130), at(600)])(
    "of %i ticks ages impulses and holds as ticking through would",
    (gap) => {
      const aged = skip(gap).state
      const ticked = tickThrough(gap)
      expect(aged.lived).toBe(ticked.lived)
      expect(aged.affect.impulses).toEqual(ticked.affect.impulses)
    }
  )

  test("leaves the mood where a held impulse alone would move it", () => {
    const held = creatureWith({
      "approval.requested": { energy: 0.3, holdsUntil: ["approval.granted"] },
    })
    const state = step(held, createState(held, { seed: 1, tickHz }), {
      events: [requested("a")],
      intents: [],
      shown: [],
      skippedTicks: 0,
    }).state
    const after = step(held, state, {
      events: [],
      intents: [],
      shown: [],
      skippedTicks: at(60),
    })
    expect(after.state.affect.mood.energy).toBe(0)
  })

  test("released as the creature wakes, a hold moved no mood during the gap", () => {
    const held = creatureWith({
      "approval.requested": { energy: 0.3, holdsUntil: ["approval.granted"] },
    })
    const state = step(held, createState(held, { seed: 1, tickHz }), {
      events: [requested("a")],
      intents: [],
      shown: [],
      skippedTicks: 0,
    }).state
    const after = step(held, state, {
      events: [resolved("a")],
      intents: [],
      shown: [],
      skippedTicks: at(60),
    })
    expect(after.state.affect.mood.energy).toBeCloseTo(moodPerTick, 15)
  })

  test("costs the same work however long it is", () => {
    expect(skip(at(10)).work).toBe(skip(at(12)).work)
    expect(skip(at(600)).work).toBe(skip(1).work)
  })

  test("moves the mood toward the aged impulses by its rate over the whole gap", () => {
    const stream = creatureWith(busy)
    const built = run(stream, at(30), busyFor(30)).at(-1)!.state
    const mood = built.affect.mood.energy
    const skipFromBuilt = (skippedTicks: number) =>
      step(stream, built, { events: [], intents: [], shown: [], skippedTicks })
        .state.affect

    expect(skipFromBuilt(at(10)).mood.energy).toBeCloseTo(
      mood + (0.2 * (at(10) + 1)) / (60 * tickHz),
      12
    )
    const after = skipFromBuilt(at(600))
    expect(after.impulses).toEqual([])
    expect(after.mood).toEqual({ pleasantness: 0, energy: 0 })
  })

  test.each([1, at(10), at(600)])(
    "of %i ticks then an event moves the mood as the event alone would",
    (gap) => {
      const fresh = createState(creature, { seed: 1, tickHz })
      const after = (skippedTicks: number) => {
        let { state } = step(creature, fresh, {
          events: [failed("t1")],
          intents: [],
          shown: [],
          skippedTicks,
        })
        for (let i = 0; i < at(0.5); i++) state = step(creature, state).state
        return state.affect.mood
      }
      expect(after(gap)).toEqual(after(0))
      expect(after(0).pleasantness).toBeLessThan(0)
    }
  )

  test("still moves the frame by at most the rate cap", () => {
    const before = start.affect.shown
    const { frame } = skip(at(600))
    expect(
      Math.abs(frame.channels["affect.energy"]! - before.energy)
    ).toBeLessThanOrEqual(rateCap + slack)
  })
})

describe("boundaries", () => {
  test.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])(
    "a step rejects %d skipped ticks",
    (skippedTicks) => {
      const state = createState(failing, { seed: 1, tickHz })
      expect(() =>
        step(failing, state, {
          events: [],
          intents: [],
          shown: [],
          skippedTicks,
        })
      ).toThrow(RangeError)
    }
  )

  test.each([
    { pleasantness: Number.NaN },
    { pleasantness: Number.POSITIVE_INFINITY },
    { energy: Number.NEGATIVE_INFINITY },
    { energy: 0.1, recoveryMs: -1 },
    { energy: 0.1, recoveryMs: Number.NaN },
    { energy: 0.1, recoveryMs: Number.POSITIVE_INFINITY },
    { energy: 0.1, holdsUntil: ["tool.succeeded"], holdCapMs: -1 },
    { energy: 0.1, holdsUntil: ["tool.succeeded"], holdCapMs: Number.NaN },
    {
      energy: 0.1,
      holdsUntil: ["tool.succeeded"],
      holdCapMs: Number.POSITIVE_INFINITY,
    },
  ] as const)("createState rejects the appraisal entry %o", (entry) => {
    const creature = creatureWith({ "tool.failed": entry })
    expect(() => createState(creature, { seed: 1, tickHz })).toThrow(RangeError)
  })

  test.each([
    { energy: 0.1, holdCapMs: 10_000 },
    { energy: 0.1, holdsUntil: [], holdCapMs: 10_000 },
  ] as const)(
    "createState rejects a hold cap with nothing to hold until: %o",
    (entry) => {
      const creature = creatureWith({ "approval.requested": entry })
      expect(() => createState(creature, { seed: 1, tickHz })).toThrow(
        RangeError
      )
    }
  )

  test("createState rejects a hold cap too long to count in ticks", () => {
    const creature = creatureWith({
      "approval.requested": {
        energy: 0.1,
        holdsUntil: ["approval.granted"],
        holdCapMs: 1e307,
      },
    })
    expect(() => createState(creature, { seed: 1, tickHz })).toThrow(RangeError)
  })

  test("createState accepts a hold cap of 0", () => {
    const creature = creatureWith({
      "approval.requested": {
        energy: 0.1,
        holdsUntil: ["approval.granted"],
        holdCapMs: 0,
      },
    })
    expect(() => createState(creature, { seed: 1, tickHz })).not.toThrow()
  })

  test("createState accepts a recovery of 0", () => {
    const creature = creatureWith({
      "tool.failed": { energy: 0.1, recoveryMs: 0 },
    })
    expect(() => createState(creature, { seed: 1, tickHz })).not.toThrow()
  })
})
