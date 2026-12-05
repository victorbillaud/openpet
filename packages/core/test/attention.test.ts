import type { ChannelMeta } from "@openpet/contract"
import { describe, expect, test } from "vitest"
import { affectDefaults } from "../src/affect.ts"
import {
  attentionDefaults,
  createState,
  msToTicks,
  nextRandom,
  step,
  type Appraisal,
  type Attention,
  type AttentionTarget,
  type Behavior,
  type Creature,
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

const creatureWith = (appraisal: Appraisal = {}): Creature => ({
  behaviors: [probe],
  appraisal,
})

interface Tick {
  readonly events?: readonly LifecycleEvent[]
  readonly skippedTicks?: number
}

/** What the probe received on each tick. */
function seen(
  creature: Creature,
  total: number,
  log: Readonly<Record<number, Tick>> = {},
  seed = 1
): Attention[] {
  let state = createState(creature, { seed, tickHz })
  const received: Attention[] = []
  for (let tick = 0; tick < total; tick++) {
    const { events = [], skippedTicks = 0 } = log[tick] ?? {}
    const next = step(creature, state, { events, intents: [], skippedTicks })
    const { channels } = next.frame
    received.push({
      target: targets[channels["body.target"]!]!,
      x: channels["body.x"]!,
      y: channels["body.y"]!,
    })
    state = next.state
  }
  return received
}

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
