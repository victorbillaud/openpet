import {
  createState,
  msToTicks,
  step,
  type Attention,
  type Creature,
  type EngineState,
  type LifecycleEvent,
} from "@openpet/core"
import { describe, expect, test } from "vitest"
import {
  blink,
  gaze,
  gazeDefaults,
  yawn,
  type GazeOptions,
} from "../src/index.ts"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
const minDart = ticks(gazeDefaults.minDartIntervalMs)
const maxDart = ticks(gazeDefaults.maxDartIntervalMs)
const neutral = { pleasantness: 0, energy: 0 }
const noDarts = { minDartIntervalMs: 3_600_000, maxDartIntervalMs: 3_600_000 }

interface Eyes {
  readonly x: number
  readonly y: number
}

const spot = (x: number, y: number): Attention => ({ target: "away", x, y })
const distance = (a: Eyes, b: Eyes) => Math.hypot(a.x - b.x, a.y - b.y)
const ahead = { x: 0, y: 0 }
/** A shift's length: `shiftMs` and `shiftPerUnitMs` for each unit it crosses. */
const shiftOver = (from: Eyes, to: Eyes) =>
  ticks(gazeDefaults.shiftMs + gazeDefaults.shiftPerUnitMs * distance(from, to))

/** Steps gaze alone, with the attention `spotAt` gives for each tick. */
function drive(
  spotAt: (tick: number) => Attention,
  total: number,
  options: Partial<GazeOptions> = {},
  seed = 1
): Eyes[] {
  const behavior = gaze(options)
  let state = behavior.init(seed, tickHz)
  const eyes: Eyes[] = []
  for (let tick = 0; tick < total; tick++) {
    const next = behavior.step(state, {
      tickHz,
      holding: false,
      babble: { speaking: false, syllables: [] },
      affect: neutral,
      attention: spotAt(tick),
    })
    eyes.push({ x: next.values["face.gazeX"]!, y: next.values["face.gazeY"]! })
    state = next.state
  }
  return eyes
}

/** The ticks on which the eyes move, from `from` on. */
const movesFrom = (eyes: readonly Eyes[], from: number) =>
  eyes
    .map((at, tick) => ({ at, tick }))
    .filter(
      ({ at, tick }) =>
        tick > from &&
        (at.x !== eyes[tick - 1]!.x || at.y !== eyes[tick - 1]!.y)
    )
    .map(({ tick }) => tick)

describe("gaze's bounds can be tuned, not switched off", () => {
  test.each([
    ["an instant shift", { shiftMs: 0 }],
    ["a shift that shortens with distance", { shiftPerUnitMs: -1 }],
    ["no wait between darts", { minDartIntervalMs: 0 }],
    ["a minimum above the maximum", { minDartIntervalMs: 2000 }],
    ["a negative radius", { dartRadius: -0.01 }],
    [
      "a radius that takes the farthest spot out of range",
      { dartRadius: 0.11 },
    ],
  ])("rejects %s", (_, options) => {
    expect(() => gaze(options)).toThrow()
  })

  test("accepts tuned bounds", () => {
    expect(() => gaze({ dartRadius: 0, shiftMs: 300 })).not.toThrow()
  })
})

describe("a shift", () => {
  const target = spot(0.5, -0.5)
  const shift = shiftOver(ahead, target)
  const eyes = drive(() => target, shift + 20, noDarts)

  test("starts on the tick gaze first sees the spot, from straight ahead", () => {
    expect(eyes[0]!.x).toBeGreaterThan(0)
    expect(eyes[0]!.x).toBeLessThan(0.5)
  })

  test("lands on attention's spot after exactly its length, and stays", () => {
    expect(eyes[shift - 2]).not.toEqual({ x: 0.5, y: -0.5 })
    for (const at of eyes.slice(shift - 1))
      expect(at).toEqual({ x: 0.5, y: -0.5 })
  })

  test("eases: monotonic, neither linear nor a jump", () => {
    const xs = eyes.slice(0, shift).map(({ x }) => x)
    xs.slice(1).forEach((x, i) => expect(x).toBeGreaterThan(xs[i]!))
    const steps = xs.map((x, i) => x - (xs[i - 1] ?? 0))
    expect(steps[0]).toBeLessThan(steps[Math.floor(shift / 2)]!)
    expect(steps.at(-1)).toBeLessThan(steps[Math.floor(shift / 2)]!)
  })

  test("starts on the tick a new spot appears", () => {
    const moved = drive(
      (tick) => (tick < 50 ? target : spot(-0.7, 0.1)),
      60,
      noDarts
    )
    expect(moved[49]).toEqual({ x: 0.5, y: -0.5 })
    expect(moved[50]!.x).toBeLessThan(0.5)
    expect(moved[50 + shiftOver(target, spot(-0.7, 0.1)) - 1]).toEqual({
      x: -0.7,
      y: 0.1,
    })
  })

  test("to a new spot mid-shift continues from where the eyes are, with no jump", () => {
    const turned = drive(
      (tick) => (tick < 2 ? target : spot(-0.7, 0.1)),
      20,
      noDarts
    )
    const from = turned[1]!
    const across = distance(from, spot(-0.7, 0.1))
    const fresh = drive(() => spot(-across, 0), 1, noDarts)[0]!
    const share = fresh.x / -across
    expect(turned[2]!.x).toBeCloseTo(from.x + (-0.7 - from.x) * share, 12)
    expect(turned[2]!.y).toBeCloseTo(from.y + (0.1 - from.y) * share, 12)
    expect(turned[2 + shiftOver(from, spot(-0.7, 0.1)) - 1]).toEqual({
      x: -0.7,
      y: 0.1,
    })
  })

  test("takes longer the farther it goes", () => {
    const landing = (from: Eyes, to: Eyes) => {
      const eyes = drive(
        (tick) => (tick < 50 ? spot(from.x, from.y) : spot(to.x, to.y)),
        100,
        noDarts
      )
      return (
        eyes.findIndex(
          (at, tick) => tick >= 50 && at.x === to.x && at.y === to.y
        ) - 49
      )
    }
    const near = landing(ahead, { x: 0.5, y: -0.5 })
    const far = landing({ x: -0.9, y: 0.3 }, { x: 0.9, y: -0.2 })
    expect(near).toBe(shiftOver(ahead, { x: 0.5, y: -0.5 }))
    expect(far).toBe(shiftOver({ x: -0.9, y: 0.3 }, { x: 0.9, y: -0.2 }))
    expect(far).toBeGreaterThan(near + 2)
  })
})

describe.each([1, 2, 3])(
  "holding one spot for ten minutes, seed %i",
  (seed) => {
    const center = { x: -0.9, y: 0.3 }
    const eyes = drive(() => spot(center.x, center.y), 600 * tickHz, {}, seed)
    const shift = shiftOver(ahead, center)
    const darts = movesFrom(eyes, shift - 1)

    test("stays within the dart radius of the spot, never drifting", () => {
      for (const at of eyes.slice(shift - 1)) {
        expect(distance(at, center)).toBeLessThanOrEqual(
          gazeDefaults.dartRadius + 1e-12
        )
      }
    })

    test("darts far enough to see: some reach past 0.04 from the spot", () => {
      const farthest = Math.max(
        ...eyes.slice(shift - 1).map((at) => distance(at, center))
      )
      expect(farthest).toBeGreaterThan(0.04)
    })

    test("darts at intervals within bounds, counted from the landing", () => {
      expect(darts.length).toBeGreaterThan((600 * tickHz) / maxDart)
      ;[shift - 1, ...darts].slice(1).forEach((tick, i, all) => {
        const gap = tick - (i === 0 ? shift - 1 : all[i - 1]!)
        expect(gap).toBeGreaterThanOrEqual(minDart)
        expect(gap).toBeLessThanOrEqual(maxDart)
      })
    })
  }
)

test("never darts during a shift", () => {
  const long = {
    shiftMs: 1000,
    shiftPerUnitMs: 0,
    minDartIntervalMs: 50,
    maxDartIntervalMs: 50,
  }
  const eyes = drive((tick) => spot(tick < 100 ? 0.5 : -0.5, 0), 200, long)
  const during = eyes.slice(99, 100 + ticks(1000))
  during.slice(1).forEach((at, i) => {
    expect(at.x).toBeLessThan(during[i]!.x)
    expect(Math.abs(at.y)).toBeLessThanOrEqual(Math.abs(during[i]!.y))
  })
})

test("writes only the gaze channels", () => {
  expect(Object.keys(gaze().channels).sort()).toEqual([
    "face.gazeX",
    "face.gazeY",
  ])
})

describe("in the engine", () => {
  const events: Readonly<Record<number, readonly LifecycleEvent[]>> = {
    600: [{ type: "turn.started", id: "t" }],
    1800: [{ type: "approval.requested", id: "a" }],
    2400: [{ type: "approval.granted", id: "a" }],
    3000: [{ type: "turn.ended", id: "t" }],
  }

  function run(creature: Creature, total: number, seed = 1) {
    let state = createState(creature, { seed, tickHz })
    const eyes: Eyes[] = []
    const states: EngineState[] = []
    for (let tick = 0; tick < total; tick++) {
      states.push(state)
      const next = step(creature, state, {
        events: events[tick] ?? [],
        intents: [],
        shown: [],
        skippedTicks: 0,
      })
      eyes.push({
        x: next.frame.channels["face.gazeX"]!,
        y: next.frame.channels["face.gazeY"]!,
      })
      state = next.state
    }
    return { eyes, states }
  }

  // No two places attention uses are 2 apart, darts included.
  const longest = ticks(gazeDefaults.shiftMs + gazeDefaults.shiftPerUnitMs * 2)

  test("follows attention's spot: once a look has run its longest shift, the eyes are within the dart radius of it", () => {
    const { eyes, states } = run({ behaviors: [gaze()] }, 4200)
    let checked = 0
    states.forEach(({ attention }, tick) => {
      const { look } = attention
      if (tick - look.since < longest + 1) return
      checked++
      expect(distance(eyes[tick]!, look)).toBeLessThanOrEqual(
        gazeDefaults.dartRadius + 1e-12
      )
    })
    expect(checked).toBeGreaterThan(3000)
  })

  test("gives the same timeline for the same seed, and another for another seed", () => {
    const creature = { behaviors: [gaze()] }
    expect(run(creature, 1200, 3).eyes).toEqual(run(creature, 1200, 3).eyes)
    expect(run(creature, 1200, 3).eyes).not.toEqual(run(creature, 1200, 4).eyes)
  })

  test("a yawn's claim leaves it untouched", () => {
    const withYawn = run({ behaviors: [gaze(), yawn()] }, 3600 * tickHz)
    expect(
      withYawn.states.some((state) => Object.hasOwn(state.claims, "yawn"))
    ).toBe(true)
    expect(withYawn.eyes).toEqual(
      run({ behaviors: [gaze()] }, 3600 * tickHz).eyes
    )
  })

  test("on a wake tick after a look started unseen, neither gaze nor blink follows the unseen look", () => {
    const creature = {
      behaviors: [blink({ gazeShiftThreshold: 0.73 }), gaze()],
    }
    let state = createState(creature, { seed: 1, tickHz })
    let started = false
    for (let tick = 0; !started && tick < 3600; tick++) {
      const next = step(creature, state)
      started = tick > 0 && next.state.attention.look !== state.attention.look
      state = next.state
    }
    expect(started).toBe(true)
    type Followed = { readonly to?: Eyes; readonly spot?: Eyes }
    const before = {
      gaze: state.behaviors["gaze"] as Followed,
      blink: state.behaviors["blink"] as Followed,
    }
    const unseen = state.attention.look
    expect(distance(before.gaze.to!, unseen)).toBeGreaterThan(0.1)
    const woke = step(creature, state, {
      events: [],
      intents: [],
      shown: [],
      skippedTicks: ticks(600_000),
    }).state
    expect((woke.behaviors["gaze"] as Followed).to).toEqual(before.gaze.to)
    expect((woke.behaviors["blink"] as Followed).spot).toEqual(
      before.blink.spot
    )
  })
})
