import type { ChannelMeta } from "@openpet/contract"
import { describe, expect, test } from "vitest"
import { affectDefaults } from "../src/affect.ts"
import {
  attentionDefaults,
  createState,
  lookTargets,
  msToTicks,
  nextRandom,
  step,
  type Appraisal,
  type Attention,
  type AttentionState,
  type AttentionTarget,
  type Behavior,
  type Creature,
  type EngineState,
  type Intent,
  type Intents,
  type LifecycleEvent,
} from "../src/index.ts"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
const minHold = ticks(attentionDefaults.minGazeHoldMs)
const maxHold = ticks(attentionDefaults.maxGazeHoldMs)
const minBreak = ticks(attentionDefaults.minBreakMs)
const maxBreak = ticks(attentionDefaults.maxBreakMs)

const targets: readonly AttentionTarget[] = ["user", "work", "away"]
const signed: ChannelMeta = {
  range: [-1, 2],
  blend: "add",
  interpolation: "linear",
}

/** Writes the attention it receives to channels of its own. */
const probe: Behavior<null> = {
  name: "probe",
  channels: { "body.target": signed, "body.x": signed, "body.y": signed },
  init: () => null,
  step: (state, { attention }) => ({
    state,
    values: {
      "body.target": targets.indexOf(attention.target),
      "body.x": attention.x,
      "body.y": attention.y,
    },
  }),
}

const creatureWith = (
  appraisal: Appraisal = {},
  intents: Intents = {}
): Creature => ({ behaviors: [probe], appraisal, intents })

interface Tick {
  readonly events?: readonly LifecycleEvent[]
  readonly intents?: readonly Intent[]
  readonly skippedTicks?: number
}

/** What the probe received on each tick, and the state after it. */
function run(
  creature: Creature,
  total: number,
  log: Readonly<Record<number, Tick>> = {},
  seed = 1
) {
  let state = createState(creature, { seed, tickHz })
  const received: Attention[] = []
  const states: EngineState[] = []
  for (let tick = 0; tick < total; tick++) {
    const { events = [], intents = [], skippedTicks = 0 } = log[tick] ?? {}
    const next = step(creature, state, { events, intents, skippedTicks })
    const { channels } = next.frame
    received.push({
      target: targets[channels["body.target"]!]!,
      x: channels["body.x"]!,
      y: channels["body.y"]!,
    })
    state = next.state
    states.push(state)
  }
  return { received, states }
}

const seen = (...args: Parameters<typeof run>) => run(...args).received

interface Look extends Attention {
  readonly start: number
  readonly length: number
}

/** Consecutive ticks with the same attention, the first and last left out. */
function looks(received: readonly Attention[]): Look[] {
  const all: Look[] = []
  received.forEach((attention, tick) => {
    const last = all.at(-1)
    if (
      last &&
      last.target === attention.target &&
      last.x === attention.x &&
      last.y === attention.y
    ) {
      all[all.length - 1] = { ...last, length: last.length + 1 }
    } else all.push({ ...attention, start: tick, length: 1 })
  })
  return all.slice(1, -1)
}

const at = (type: LifecycleEvent["type"], id = "a"): LifecycleEvent =>
  type === "session.start" ? { type } : ({ type, id } as LifecycleEvent)

const within = (look: Look, from: number, to: number) =>
  look.length >= from && look.length <= to

describe("an approval pending", () => {
  const received = seen(creatureWith(), 3600, {
    0: { events: [at("approval.requested")] },
  })
  const rest = looks(received).slice(1)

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
  const received = seen(creatureWith(), 3600, log)
  const rest = looks(received).slice(1)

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
    1200: { events: [at("approval.resolved")] },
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

  // turn.ended is observed, and rule 4 is "the turn just ended", so an end
  // with no turn open still owes its look.
  test.each<[string, Appraisal, Readonly<Record<number, Tick>>]>([
    ["was never started", {}, {}],
    [
      "already ran out at its cap",
      { "turn.started": { holdsUntil: ["turn.ended"], holdCapMs: 2000 } },
      { 0: { events: [at("turn.started", "t1")] } },
    ],
  ])(
    "owes one look at the user when the turn that ends %s",
    (_, appraisal, log) => {
      const end = ticks(2000) + 300
      const received = seen(creatureWith(appraisal), end + 600, {
        ...log,
        [end]: { events: [at("turn.ended", "t1")] },
      })
      expect(
        received.slice(0, end).some(({ target }) => target === "user")
      ).toBe(false)
      const users = looks(received.slice(end)).filter(
        ({ target }) => target === "user"
      )
      expect(users).toHaveLength(1)
    }
  )

  test("owes nothing when a turn starts on the same tick, even once that turn runs out", () => {
    const capped = creatureWith({
      "turn.started": { holdsUntil: ["turn.ended"], holdCapMs: 15_000 },
    })
    const received = seen(capped, 600 + ticks(15_000) + 600, {
      0: { events: [at("turn.started", "t1")] },
      600: { events: [at("turn.ended", "t1"), at("turn.started", "t2")] },
    })
    expect(received.some(({ target }) => target === "user")).toBe(false)
  })
})

describe.each([1, 2, 3])("idle for an hour, seed %i", (seed) => {
  const received = seen(creatureWith(), 3600 * tickHz, {}, seed)
  const all = looks(received)

  test("never looks at the user or the work", () => {
    expect(received.every(({ target }) => target === "away")).toBe(true)
  })

  test("looks at spots inside the away region, on both sides, each apart from the last", () => {
    const [nearest, farthest] = [0.5, 0.9]
    for (const { x, y } of received) {
      expect(Math.abs(x)).toBeGreaterThanOrEqual(nearest)
      expect(Math.abs(x)).toBeLessThanOrEqual(farthest)
      expect(y).toBeGreaterThanOrEqual(-0.2)
      expect(y).toBeLessThanOrEqual(0.3)
    }
    expect(new Set(received.map(({ x }) => Math.sign(x)))).toEqual(
      new Set([-1, 1])
    )
    all.slice(1).forEach((look, i) => {
      const dx = look.x - all[i]!.x
      const dy = look.y - all[i]!.y
      expect(Math.sqrt(dx * dx + dy * dy)).toBeGreaterThanOrEqual(
        attentionDefaults.minShift
      )
    })
  })
})

describe.each([1, 2, 3])("a dense random log, seed %i", (seed) => {
  const types = [
    "turn.started",
    "turn.ended",
    "approval.requested",
    "approval.resolved",
  ] as const
  const log: Record<number, Tick> = {}
  let random = seed
  for (let tick = 0; tick < 36_000; tick++) {
    const roll = nextRandom(random)
    random = roll.seed
    if (roll.value >= 0.1) continue
    const pick = nextRandom(random)
    random = pick.seed
    const type = types[Math.floor(pick.value * types.length)]!
    log[tick] = { events: [at(type, `${Math.floor(pick.value * 1000) % 3}`)] }
  }
  const all = looks(seen(creatureWith(), 36_000, log, seed))

  test("changes the look often, but never sooner than the shortest hold or later than the longest", () => {
    expect(all.length).toBeGreaterThan(36_000 / maxHold)
    for (const look of all) {
      expect(within(look, minHold, maxHold)).toBe(true)
    }
  })
})

describe("caps", () => {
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
    ["approval.requested", "approval.resolved", "user"],
  ] as const)(
    "%s counts until exactly its cap, its entry's or the default",
    (type, end, target) => {
      const capped = creatureWith({
        [type]: { holdsUntil: [end], holdCapMs: 2000 },
      })
      expect(targetAt(capped, type, ticks(2000) - 1)).toBe(target)
      expect(targetAt(capped, type, ticks(2000))).toBe("away")
      const plain = creatureWith()
      expect(targetAt(plain, type, ticks(2000))).toBe(target)
      expect(targetAt(plain, type, ticks(affectDefaults.holdCapMs) - 1)).toBe(
        target
      )
      expect(targetAt(plain, type, ticks(affectDefaults.holdCapMs))).toBe(
        "away"
      )
    }
  )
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
        { 0: { events: [at("turn.started")] }, 600: asks("away") },
        seed
      )
      const all = looks(received)
      const index = all.findIndex(({ start }) => start >= 600)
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
      600: { events: [at("approval.resolved")] },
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

  test("away while looking away gives a new spot", () => {
    const { states } = run(looking, 600, { 300: asks("away") })
    const asked = states
      .slice(300)
      .find(({ attention }) => attention.look.rule === 2)
    expect(asked?.attention.look.target).toBe("away")
  })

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
  const plain = run(creature, 1200)
  const starts = plain.states.flatMap((state, tick) =>
    tick > 0 && state.attention.look !== plain.states[tick - 1]!.attention.look
      ? [tick]
      : []
  )
  const gap = ticks(600_000)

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

describe("idle looks away, over 20 seeds and 30 lived minutes each", () => {
  const { away, minShift } = attentionDefaults
  /** Each look an idle run started after its first, with the state it started from. */
  const started = [...Array(20).keys()].flatMap((i) => {
    const creature = creatureWith()
    let state = createState(creature, { seed: i + 1, tickHz })
    const found: { from: AttentionState; to: AttentionState }[] = []
    for (let tick = 0; tick < 30 * 60 * tickHz; tick++) {
      const next = step(creature, state).state
      if (next.attention.look !== state.attention.look) {
        found.push({ from: state.attention, to: next.attention })
      }
      state = next
    }
    return found
  })
  const drawn = (seed: number) => {
    const side = nextRandom(nextRandom(seed).seed)
    const across = nextRandom(side.seed)
    const up = nextRandom(across.seed)
    return {
      x:
        (side.value < 0.5 ? -1 : 1) *
        (away.x[0] + (away.x[1] - away.x[0]) * across.value),
      y: away.y[0] + (away.y[1] - away.y[0]) * up.value,
      seed: up.seed,
    }
  }
  const apart = (a: Attention, b: { x: number; y: number }) =>
    Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)

  test("each lands inside the away region, at least minShift from the last, after four draws", () => {
    expect(started.length).toBeGreaterThan(10_000)
    for (const { from, to } of started) {
      const { look } = to
      expect(look.target).toBe("away")
      expect(Math.abs(look.x)).toBeGreaterThanOrEqual(away.x[0])
      expect(Math.abs(look.x)).toBeLessThanOrEqual(away.x[1])
      expect(look.y).toBeGreaterThanOrEqual(away.y[0])
      expect(look.y).toBeLessThanOrEqual(away.y[1])
      expect(apart(look, from.look)).toBeGreaterThanOrEqual(minShift - 1e-12)
      expect(to.seed).toBe(drawn(from.seed).seed)
    }
  })

  test("a draw too close to the last spot stays on its side and keeps its height, moving the way it lay unless that leaves the region", () => {
    const close = started.filter(
      ({ from }) => apart(from.look, drawn(from.seed)) < minShift
    )
    expect(close.length).toBeGreaterThan(100)
    for (const { from, to } of close) {
      expect(Math.sign(to.look.x)).toBe(Math.sign(from.look.x))
      expect(to.look.y).toBe(drawn(from.seed).y)
      expect(Math.abs(Math.abs(to.look.x) - Math.abs(from.look.x))).toBeCloseTo(
        minShift,
        12
      )
      const last = Math.abs(from.look.x)
      const outward = Math.abs(drawn(from.seed).x) > last
      const fits = outward
        ? last + minShift <= away.x[1]
        : last - minShift >= away.x[0]
      expect(Math.abs(to.look.x) > last).toBe(fits ? outward : !outward)
    }
  })

  // With n looks a fair side draw changes side with a share whose standard
  // deviation is 0.5 / sqrt(n), under 0.005 here, so 0.45 to 0.55 is ten of
  // them either way.
  test("about half of them change side", () => {
    const changes = started.filter(
      ({ from, to }) => Math.sign(from.look.x) !== Math.sign(to.look.x)
    ).length
    expect(changes / started.length).toBeGreaterThan(0.45)
    expect(changes / started.length).toBeLessThan(0.55)
  })
})
