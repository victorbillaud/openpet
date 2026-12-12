import {
  attentionDefaults,
  createState,
  defaultTickHz,
  msToTicks,
  nextRandom,
  step,
  type Attention,
  type AttentionState,
} from "@openpet/core"
import { beforeAll, describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { loadFixture, looksOf, stepInputsOf } from "../replay/replay.ts"
import {
  at,
  creatureWith,
  looks,
  maxHold,
  minHold,
  seen,
  tickHz,
  within,
  type Look,
  type Tick,
} from "../../packages/core/test/attention-probe.ts"

describe.each([1, 2, 3])("idle for an hour, seed %i", (seed) => {
  let received: Attention[]
  let all: Look[]
  beforeAll(() => {
    received = seen(creatureWith(), 3600 * tickHz, {}, seed)
    all = looks(received)
  })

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
    "approval.granted",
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
  let all: Look[]
  beforeAll(() => {
    all = looks(seen(creatureWith(), 36_000, log, seed))
  })

  test("changes the look often, but never sooner than the shortest hold or later than the longest", () => {
    expect(all.length).toBeGreaterThan(36_000 / maxHold)
    for (const look of all) {
      expect(within(look, minHold, maxHold)).toBe(true)
    }
  })
})

describe("idle looks away, over 20 seeds and 30 lived minutes each", () => {
  const { away, minShift } = attentionDefaults
  /** Each look an idle run started after its first, with the state it started from. */
  let started: { from: AttentionState; to: AttentionState }[]
  beforeAll(() => {
    started = [...Array(20).keys()].flatMap((i) => {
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

describe("approval-long, an approval pending for 30 min in an open turn", () => {
  test("keeps attention on the user, with breaks away, for the whole wait", () => {
    const fixture = loadFixture("approval-long")
    const inputs = [...stepInputsOf(creature, fixture, defaultTickHz)]
    const tickOf = (type: string) =>
      inputs.findIndex((input) => input.events.some((e) => e.type === type))
    const requested = tickOf("approval.requested")
    const granted = tickOf("approval.granted")
    const ticks = (ms: number) => msToTicks(ms, defaultTickHz)
    expect(granted - requested).toBeGreaterThanOrEqual(ticks(30 * 60_000))
    const waiting = looksOf(creature, fixture).filter(
      ({ tick }) => tick > requested && tick < granted
    )
    expect(waiting.length).toBeGreaterThan(
      ticks(30 * 60_000) /
        ticks(attentionDefaults.maxGazeHoldMs + attentionDefaults.maxBreakMs)
    )
    for (const look of waiting) {
      expect(look).toMatchObject({ rule: 1, approvals: 1 })
      expect(["user", "away"]).toContain(look.target)
    }
    expect(waiting.at(-1)!.tick).toBeGreaterThan(
      granted - ticks(attentionDefaults.maxGazeHoldMs)
    )
  })
})
