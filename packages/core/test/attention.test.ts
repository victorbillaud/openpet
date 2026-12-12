import { beforeAll, describe, expect, test } from "vitest"
import {
  attentionDefaults,
  createState,
  lookTargets,
  nextRandom,
  type Attention,
  type AttentionTarget,
  type Behavior,
  type Creature,
  type EngineState,
  type Intent,
} from "../src/index.ts"
import {
  at,
  creatureWith,
  looks,
  maxHold,
  minHold,
  probe,
  run,
  seen,
  signed,
  targets,
  tickHz,
  ticks,
  within,
  type Look,
  type Tick,
} from "./attention-probe.ts"

const minBreak = ticks(attentionDefaults.minBreakMs)
const maxBreak = ticks(attentionDefaults.maxBreakMs)

describe("an approval pending", () => {
  let rest: Look[]
  beforeAll(() => {
    const received = seen(creatureWith(), 3600, {
      0: { events: [at("approval.requested")] },
    })
    rest = looks(received).slice(1)
  })

  test("looks at the user, never past the longest hold, with breaks away between", () => {
    expect(
      rest.filter(({ target }) => target === "user").length
    ).toBeGreaterThan(5)
    rest.forEach((look, i) => {
      if (look.target === "user") {
        expect(within(look, minHold, maxHold)).toBe(true)
      } else {
        expect(look.target).toBe("away")
        expect(within(look, minBreak, maxBreak)).toBe(true)
        expect(rest[i + 1]?.target ?? "user").toBe("user")
      }
    })
  })
})

describe("a turn open", () => {
  const log = { 0: { events: [at("turn.started")] } }
  let rest: Look[]
  beforeAll(() => {
    const received = seen(creatureWith(), 3600, log)
    rest = looks(received).slice(1)
  })

  test("looks at the work, never past the longest hold, with breaks away between", () => {
    expect(
      rest.filter(({ target }) => target === "work").length
    ).toBeGreaterThan(5)
    rest.forEach((look, i) => {
      if (look.target === "work") {
        expect(within(look, minHold, maxHold)).toBe(true)
      } else {
        expect(look.target).toBe("away")
        expect(within(look, minBreak, maxBreak)).toBe(true)
        expect(rest[i + 1]?.target ?? "work").toBe("work")
      }
    })
  })

  test("ignores tool events, during the turn and after it", () => {
    const ended = { ...log, 1800: { events: [at("turn.ended")] } }
    const tools: Record<number, Tick> = {}
    for (let tick = 10; tick < 3600; tick += 37) {
      tools[tick] = { events: [at("tool.started", `t${tick}`)] }
      tools[tick + 1] = {
        events: [at(tick % 2 ? "tool.failed" : "tool.succeeded", `t${tick}`)],
      }
    }
    expect(seen(creatureWith(), 3600, { ...tools, ...ended })).toEqual(
      seen(creatureWith(), 3600, ended)
    )
  })
})

test("an approval beats a working turn, and work comes back once it resolves", () => {
  const received = seen(creatureWith(), 1800, {
    0: { events: [at("turn.started")] },
    600: { events: [at("approval.requested")] },
    1200: { events: [at("approval.granted")] },
  })
  const during = received.slice(600 + minHold + 2, 1200)
  expect(during.some(({ target }) => target === "user")).toBe(true)
  expect(during.every(({ target }) => target !== "work")).toBe(true)
  expect(
    received
      .slice(1200, 1200 + minHold + 2)
      .some(({ target }) => target === "work")
  ).toBe(true)
})

describe("the end of the last open turn", () => {
  test("looks at the user once, for one look, then never again while idle", () => {
    const received = seen(creatureWith(), 600 + 3600, {
      0: { events: [at("turn.started")] },
      600: { events: [at("turn.ended")] },
    })
    const users = looks(received.slice(600)).filter(
      ({ target }) => target === "user"
    )
    expect(users).toHaveLength(1)
    expect(within(users[0]!, minHold, maxHold)).toBe(true)
  })

  test.each(["turn.failed", "turn.cancelled"] as const)(
    "owes one look at the user when it ends with %s",
    (end) => {
      const received = seen(creatureWith(), 600 + 3600, {
        0: { events: [at("turn.started")] },
        600: { events: [at(end)] },
      })
      const users = looks(received.slice(600)).filter(
        ({ target }) => target === "user"
      )
      expect(users).toHaveLength(1)
    }
  )

  test.each([
    [
      "the turn that ends was never started",
      0,
      { 300: { events: [at("turn.ended", "t1")] } },
    ],
    [
      "the same turn ends twice",
      1,
      {
        0: { events: [at("turn.started", "t1")] },
        300: { events: [at("turn.ended", "t1")] },
        3000: { events: [at("turn.ended", "t1")] },
      },
    ],
  ] as const)(
    "owes no look for an end that closes nothing: %s",
    (_, owed, log) => {
      const received = seen(creatureWith(), 3000 + 3600, log)
      const users = looks(received).filter(({ target }) => target === "user")
      expect(users).toHaveLength(owed)
    }
  )

  test("owes nothing when a turn starts on the same tick", () => {
    const received = seen(creatureWith(), 600 + 3600, {
      0: { events: [at("turn.started", "t1")] },
      600: { events: [at("turn.ended", "t1"), at("turn.started", "t2")] },
    })
    expect(received.some(({ target }) => target === "user")).toBe(false)
  })

  test("owes nothing when the agent's next turn closes it", () => {
    const received = seen(creatureWith(), 600 + 3600, {
      0: { events: [at("turn.started", "t1")] },
      600: { events: [at("turn.started", "t2")] },
    })
    expect(received.some(({ target }) => target === "user")).toBe(false)
  })

  test("owes nothing while another agent's turn is open", () => {
    const sub = { type: "turn.started", id: "t1", agent: "a1" } as const
    const received = seen(creatureWith(), 600 + 3600, {
      0: { events: [at("turn.started", "t1"), sub] },
      600: { events: [at("turn.ended", "t1")] },
    })
    expect(received.some(({ target }) => target === "user")).toBe(false)
    expect(
      received.slice(600 + minHold + 2).some(({ target }) => target === "work")
    ).toBe(true)
  })
})

describe("with no timer", () => {
  /** The target on the wake tick after a gap, with `type` opened on tick 0. */
  const targetAt = (
    creature: Creature,
    type: "turn.started" | "approval.requested",
    lived: number
  ) =>
    seen(creature, 3, {
      0: { events: [at(type)] },
      1: { skippedTicks: lived - 1 },
    })[2]!.target

  test.each([
    ["turn.started", "turn.ended", "work"],
    ["approval.requested", "approval.granted", "user"],
  ] as const)(
    "%s keeps its look for 30 lived minutes, whatever cap the affect holds it for",
    (type, end, target) => {
      const capped = creatureWith({
        [type]: { holdsUntil: [end], holdCapMs: 2000 },
      })
      for (const creature of [creatureWith(), capped]) {
        expect(targetAt(creature, type, ticks(30 * 60_000))).toBe(target)
      }
    }
  )

  test("an approval stays pending until its agent's turn closes", () => {
    const received = seen(creatureWith(), 1800, {
      0: { events: [at("turn.started", "t1")] },
      10: { events: [at("approval.requested", "a1")] },
      600: { events: [at("turn.ended", "t1")] },
    })
    expect(
      received
        .slice(10 + minHold + 2, 600)
        .every(({ target }) => target !== "work")
    ).toBe(true)
    const users = looks(received.slice(600 + maxHold + maxBreak)).filter(
      ({ target }) => target === "user"
    )
    expect(users).toEqual([])
  })
})

describe("a wake tick", () => {
  test("looks at the work when a turn starts on it", () => {
    const received = seen(creatureWith(), 3, {
      1: { skippedTicks: 1000, events: [at("turn.started")] },
    })
    expect(received[2]!.target).toBe("work")
  })

  test("owes no look at the user when the turn ends on it", () => {
    const received = seen(creatureWith(), 1200, {
      0: { events: [at("turn.started")] },
      100: { skippedTicks: 1000, events: [at("turn.ended")] },
    })
    expect(received.some(({ target }) => target === "user")).toBe(false)
  })

  test("drops a look at the user owed before the gap", () => {
    const log: Record<number, Tick> = {
      0: { events: [at("turn.started")] },
      [minHold + 1]: { events: [at("turn.ended")] },
    }
    const user = ({ target }: Attention) => target === "user"
    expect(seen(creatureWith(), 1200, log).some(user)).toBe(true)
    expect(
      seen(creatureWith(), 1200, {
        ...log,
        [minHold + 2]: { skippedTicks: 1000 },
      }).some(user)
    ).toBe(false)
  })
})

test("an interrupt leaves open work and its looks as they were", () => {
  const log = {
    0: { events: [at("turn.started")] },
    300: { events: [at("approval.requested")] },
  }
  expect(
    seen(creatureWith(), 1800, {
      ...log,
      200: { interrupted: true },
      900: { interrupted: true },
    })
  ).toEqual(seen(creatureWith(), 1800, log))
})

test("session.start closes every open turn and approval", () => {
  const received = seen(creatureWith(), 1800, {
    0: { events: [at("turn.started"), at("approval.requested")] },
    600: { events: [at("session.start")] },
  })
  expect(
    received.slice(600 + minHold + 2).every(({ target }) => target === "away")
  ).toBe(true)
})

test("a look that ended inside a skipped gap is replaced on the wake tick", () => {
  const spotAfter = (skippedTicks: number) =>
    seen(creatureWith(), 3, { 1: { skippedTicks } })[2]!
  const first = seen(creatureWith(), 1)[0]!
  expect(spotAfter(minHold - 2)).toEqual(first)
  expect(spotAfter(maxHold)).not.toEqual(first)
})

test("the work spot is fixed for a run, below and to one side, and the side follows the seed", () => {
  const sides = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    const work = seen(
      creatureWith(),
      3600,
      { 0: { events: [at("turn.started")] } },
      seed
    ).filter(({ target }) => target === "work")
    expect(work.length).toBeGreaterThan(0)
    for (const { x, y } of work) {
      expect(Math.abs(x)).toBe(0.5)
      expect(y).toBe(-0.5)
      expect(x).toBe(work[0]!.x)
    }
    return work[0]!.x
  })
  expect(new Set(sides)).toEqual(new Set([-0.5, 0.5]))
})

test("adding a behavior never changes attention", () => {
  const log = {
    0: { events: [at("turn.started")] },
    900: { events: [at("approval.requested")] },
  }
  const other: Behavior<number> = {
    name: "other",
    channels: { "body.other": signed },
    init: (seed) => seed,
    step: (state) => ({
      state: nextRandom(state).seed,
      values: { "body.other": 0 },
    }),
  }
  expect(seen({ behaviors: [probe, other] }, 1800, log)).toEqual(
    seen(creatureWith(), 1800, log)
  )
})

test("createState rejects a behavior named attention", () => {
  expect(() =>
    createState(
      { behaviors: [{ ...probe, name: "attention" }] },
      { seed: 1, tickHz }
    )
  ).toThrow(/attention/)
})

describe("the look intent", () => {
  const looking = creatureWith({}, { look: ["user", "work", "away"] })
  const asks = (target: AttentionTarget): Tick => ({
    intents: [{ verb: "look", target }],
  })
  const count = (received: readonly Attention[], target: AttentionTarget) =>
    looks(received).filter((look) => look.target === target)

  test("a look at the work while idle gives exactly one look at it, then idle again", () => {
    const received = seen(looking, 1800, { 300: asks("work") })
    const work = count(received, "work")
    expect(work).toHaveLength(1)
    expect(within(work[0]!, minHold, maxHold)).toBe(true)
    expect(work[0]!.start).toBeLessThanOrEqual(300 + minHold)
    const after = received.slice(work[0]!.start + work[0]!.length)
    expect(after.every(({ target }) => target === "away")).toBe(true)
  })

  test("a look away during a turn gives one look of a look's length, then the work again", () => {
    const lengths = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
      const received = seen(
        looking,
        1800,
        { 0: { events: [at("turn.started")] }, [minHold + 1]: asks("away") },
        seed
      )
      const all = looks(received)
      const index = all.findIndex(({ start }) => start >= 2 * minHold)
      const asked = all[index]!
      expect(asked.target).toBe("away")
      expect(within(asked, minHold, maxHold)).toBe(true)
      expect(all[index + 1]!.target).toBe("work")
      return asked.length
    })
    expect(lengths.some((length) => length > maxBreak)).toBe(true)
  })

  test("changes nothing while an approval is pending", () => {
    const log: Record<number, Tick> = {
      0: { events: [at("approval.requested")] },
    }
    const asking: Record<number, Tick> = { ...log }
    for (let tick = 1; tick < 1200; tick += 50) {
      asking[tick] = asks(targets[tick % 3]!)
    }
    asking[0] = { ...log[0], ...asks("work") }
    expect(run(looking, 1200, asking).states).toEqual(
      run(looking, 1200, log).states
    )
  })

  test("is dropped when an approval arrives before it starts", () => {
    const received = seen(looking, 1800, {
      1: asks("work"),
      2: { events: [at("approval.requested")] },
      600: { events: [at("approval.granted")] },
    })
    expect(received.some(({ target }) => target === "work")).toBe(false)
  })

  test.each([
    ["user", "work"],
    ["work", "user"],
  ] as const)(
    "the newest of two on one tick wins: %s then %s",
    (first, last) => {
      const received = seen(looking, 1200, {
        300: { intents: [asks(first).intents![0]!, asks(last).intents![0]!] },
      })
      expect(count(received, last)).toHaveLength(1)
      expect(count(received, first)).toHaveLength(0)
    }
  )

  test("a later look replaces one that hasn't started", () => {
    const received = seen(looking, 1200, { 1: asks("user"), 2: asks("work") })
    expect(count(received, "work")).toHaveLength(1)
    expect(count(received, "user")).toHaveLength(0)
  })

  test("at a target the creature doesn't declare, or to a creature declaring none, changes nothing", () => {
    const log = { 0: { events: [at("turn.started")] } }
    const asking = { ...log, 100: asks("work"), 400: asks("user") }
    const some = creatureWith({}, { look: ["away"] })
    expect(run(some, 1200, asking).states).toEqual(run(some, 1200, log).states)
    const none = creatureWith()
    expect(run(none, 1200, asking).states).toEqual(run(none, 1200, log).states)
  })

  test("at the user while already looking at the user starts no second look", () => {
    const { states } = run(looking, 1200, {
      100: asks("user"),
      110: asks("user"),
    })
    const starts = new Set(
      states
        .filter(({ attention }) => attention.look.target === "user")
        .map(({ attention }) => attention.look.since)
    )
    expect(starts.size).toBe(1)
  })

  /** The first tick whose state looks at `target`, so a look sent on the next tick arrives during it. */
  const lookingAt = (
    states: readonly EngineState[],
    target: AttentionTarget,
    rule: number
  ) =>
    states.findIndex(
      ({ attention }) =>
        attention.look.target === target && attention.look.rule === rule
    )

  test("at the work during a look at the work is dropped: the look keeps its length and no break starts", () => {
    const log = { 0: { events: [at("turn.started")] } }
    const without = run(looking, 1200, log).states
    const tick = lookingAt(without, "work", 3) + 1
    expect(tick).toBeGreaterThan(0)
    expect(run(looking, 1200, { ...log, [tick]: asks("work") }).states).toEqual(
      without
    )
  })

  test("at the user during the owed look at the user is dropped", () => {
    const log = {
      0: { events: [at("turn.started")] },
      300: { events: [at("turn.ended")] },
    }
    const without = run(looking, 1200, log).states
    const tick = lookingAt(without, "user", 4) + 1
    expect(tick).toBeGreaterThan(300)
    expect(run(looking, 1200, { ...log, [tick]: asks("user") }).states).toEqual(
      without
    )
  })

  test("the newest of two on one tick wins even when it is the place already looked at", () => {
    const log = { 0: { events: [at("turn.started")] } }
    const without = run(looking, 1200, log).states
    const tick = lookingAt(without, "work", 3) + 1
    const both: Tick = {
      intents: [...asks("user").intents!, ...asks("work").intents!],
    }
    expect(run(looking, 1200, { ...log, [tick]: both }).states).toEqual(without)
  })

  test("dense away requests leave idle looks at their drawn spots and lengths", () => {
    const dense = Object.fromEntries(
      Array.from({ length: 1200 }, (_, tick) => [tick, asks("away")])
    )
    expect(seen(looking, 1200, dense)).toEqual(seen(looking, 1200))
  })

  test.each(["work", "user"] as const)(
    "dense %s requests leave its breaks intact",
    (target) => {
      const log: Record<number, Tick> = {
        0:
          target === "work"
            ? { events: [at("turn.started")] }
            : { shown: [{ units: 1, ended: false }] },
      }
      const without = seen(looking, 2400, log)
      for (let tick = minHold + 1; tick < 2400; tick++) log[tick] = asks(target)
      expect(seen(looking, 2400, log)).toEqual(without)
    }
  )

  test.each([90, 30])(
    "a newer look replaces a running one from an earlier intent once it has held its minimum: %i ticks apart",
    (apart) => {
      const { states } = run(looking, 900, {
        300: asks("work"),
        [300 + apart]: asks("user"),
      })
      expect(states[300]!.attention.look).toMatchObject({
        target: "work",
        since: 300,
      })
      const moved = Math.max(300 + apart, 300 + minHold)
      expect(states[moved - 1]!.attention.look.target).toBe("work")
      expect(states[moved]!.attention.look).toMatchObject({
        target: "user",
        since: moved,
      })
    }
  )

  test("the look owed at the user starts no second look when the eyes are already on the user", () => {
    const { states } = run(looking, 1200, {
      100: asks("user"),
      101: { events: [at("turn.started")] },
      102: { events: [at("turn.ended")] },
    })
    expect(states[102]!.attention).toMatchObject({
      look: { target: "user", since: 100 },
      owed: true,
    })
    const starts = new Set(
      states
        .filter(({ attention }) => attention.look.target === "user")
        .map(({ attention }) => attention.look.since)
    )
    expect(starts).toEqual(new Set([100]))
  })

  test("waiting is dropped by session.start", () => {
    const received = seen(looking, 1200, {
      1: asks("work"),
      2: { events: [at("session.start")] },
    })
    expect(received.some(({ target }) => target === "work")).toBe(false)
  })

  test("waiting before a skipped gap is dropped on the wake tick", () => {
    const received = seen(looking, 1200, {
      1: asks("work"),
      2: { skippedTicks: 10 },
    })
    expect(received.some(({ target }) => target === "work")).toBe(false)
  })

  test("waiting is dropped by an interrupt", () => {
    const received = seen(looking, 1200, {
      1: asks("work"),
      2: { interrupted: true },
    })
    expect(received.some(({ target }) => target === "work")).toBe(false)
  })

  test("asked on an interrupt's tick is kept", () => {
    const received = seen(looking, 1200, {
      2: { ...asks("work"), interrupted: true },
    })
    expect(received.some(({ target }) => target === "work")).toBe(true)
  })

  test("leaves feel as it was", () => {
    const feeling = creatureWith({}, { feel: ["curious"], look: ["work"] })
    const feel: Intent = { verb: "feel", emotion: "curious", level: "clearly" }
    const affect = (log: Record<number, Tick>) =>
      run(feeling, 600, log).states.map((state) => state.affect)
    expect(
      affect({ 100: { intents: [feel, ...asks("work").intents!] } })
    ).toEqual(affect({ 100: { intents: [feel] } }))
  })

  test("lookTargets lists exactly user, work and away, frozen", () => {
    expect(Object.keys(lookTargets)).toEqual(["user", "work", "away"])
    expect(Object.isFrozen(lookTargets)).toBe(true)
  })

  test("createState accepts every target in lookTargets", () => {
    const look = Object.keys(lookTargets) as AttentionTarget[]
    expect(() =>
      createState(
        { behaviors: [probe], intents: { look } },
        { seed: 1, tickHz }
      )
    ).not.toThrow()
  })

  test.each(["sky", "User", "", "toString", "__proto__"])(
    "createState rejects %j, a word outside lookTargets",
    (word) => {
      expect(Object.hasOwn(lookTargets, word)).toBe(false)
      expect(() =>
        createState(
          { behaviors: [probe], intents: { look: [word as AttentionTarget] } },
          { seed: 1, tickHz }
        )
      ).toThrow(RangeError)
    }
  )
})

describe("a wake tick", () => {
  const creature = creatureWith()
  let plain: ReturnType<typeof run>
  let starts: number[]
  beforeAll(() => {
    plain = run(creature, 1200)
    starts = plain.states.flatMap((state, tick) =>
      tick > 0 &&
      state.attention.look !== plain.states[tick - 1]!.attention.look
        ? [tick]
        : []
    )
  })
  const gap = ticks(600_000)

  test.each([
    ["turn.started", "work"],
    ["approval.requested", "user"],
  ] as const)(
    "resumes %s from the last target handed to behaviors",
    (type, target) => {
      const start = { events: [at(type)] }
      const first = run(creature, minHold + 1, { 0: start }).states[minHold]!
        .attention.look
      expect(first.target).toBe(target)
      for (const last of [minHold, first.until]) {
        const { received, states } = run(creature, last + 3, {
          0: start,
          [last + 1]: { skippedTicks: gap },
        })
        const unseen = states[last]!.attention.look
        expect(unseen.since).toBe(last)
        expect(received[last + 1]!.target).not.toBe(unseen.target)
        expect(received[last + 2]!.target).toBe(unseen.target)
      }
    }
  )

  test("a new away spot on wake stays clear of the last visible spot", () => {
    const seed = 8
    const last = run(creature, 1, {}, seed).states[0]!.attention.look.until
    const { received } = run(
      creature,
      last + 3,
      { [last + 1]: { skippedTicks: gap } },
      seed
    )
    const from = received[last + 1]!
    const to = received[last + 2]!
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeGreaterThanOrEqual(
      attentionDefaults.minShift
    )
  })

  test("hands behaviors the look they were last handed when a look started on the last tick before the gap", () => {
    const last = starts[1]!
    const { received, states } = run(creature, last + 3, {
      [last + 1]: { skippedTicks: gap },
    })
    const unseen = states[last]!.attention.look
    expect(received[last]).not.toEqual({
      target: unseen.target,
      x: unseen.x,
      y: unseen.y,
    })
    expect(received[last + 1]).toEqual(received[last])
    const { look } = states[last + 1]!.attention
    expect(received[last + 2]).toEqual({
      target: look.target,
      x: look.x,
      y: look.y,
    })
  })

  test("hands behaviors the current look when none started on the last tick before the gap", () => {
    const last = starts[1]! + 5
    expect(starts).not.toContain(last)
    const { received } = run(creature, last + 2, {
      [last + 1]: { skippedTicks: gap },
    })
    expect(received[last + 1]).toEqual(received[last])
    expect(received.slice(0, last + 1)).toEqual(
      plain.received.slice(0, last + 1)
    )
  })
})
