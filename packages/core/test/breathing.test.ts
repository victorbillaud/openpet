import { describe, expect, test } from "vitest"
import { initialBreathing, stepBreathing } from "../src/breathing.ts"
import {
  breathingDefaults,
  createState,
  msToTicks,
  type BreathingOptions,
} from "../src/index.ts"

const tickHz = 60
const shortest = msToTicks(breathingDefaults.shortestPeriodMs, tickHz)
const longest = msToTicks(breathingDefaults.longestPeriodMs, tickHz)

/**
 * Steps breathing alone with the energy each tick gives, and returns each
 * whole breath's length in ticks. Only a breath's first tick is exhaled.
 */
function breaths(
  energyAt: (tick: number) => number,
  { seed = 1, ticks = 60 * tickHz } = {}
) {
  let state = initialBreathing(seed, breathingDefaults, tickHz)
  const starts: number[] = []
  for (let tick = 0; tick < ticks; tick++) {
    const next = stepBreathing(state, breathingDefaults, energyAt(tick), tickHz)
    if (next.breath === 0) starts.push(tick)
    state = next.state
  }
  return starts.slice(1).map((start, i) => start - starts[i]!)
}

const firstBreath = (energy: number, seed = 1) =>
  breaths(() => energy, { seed, ticks: 2 * longest + 1 })[0]!

describe("breathing follows energy", () => {
  test("higher energy gives a shorter breath", () => {
    for (const seed of [1, 2, 3]) {
      expect(firstBreath(0.3, seed)).toBeLessThan(firstBreath(0, seed))
      expect(firstBreath(0, seed)).toBeLessThan(firstBreath(-0.2, seed))
    }
  })

  test("a waiting approval's energy breathes faster than a busy turn's, neither at the bound", () => {
    // The demo creature: a turn with tools reaches 0.3, a pending approval
    // holds 0.45.
    for (const seed of [1, 2, 3]) {
      expect(firstBreath(0.45, seed)).toBeLessThan(firstBreath(0.3, seed))
      expect(firstBreath(0.45, seed)).toBeGreaterThan(firstBreath(1, seed))
    }
  })

  test("lower energy never gives a faster breath, from -1 to 1", () => {
    for (const seed of [1, 2, 3]) {
      const lengths = Array.from({ length: 41 }, (_, i) =>
        firstBreath(-1 + i * 0.05, seed)
      )
      lengths.slice(1).forEach((length, i) => {
        expect(length).toBeLessThanOrEqual(lengths[i]!)
      })
    }
  })

  test("a breath keeps its speed when the energy changes partway through", () => {
    for (const seed of [1, 2, 3]) {
      const calm = firstBreath(0, seed)
      const roused = breaths((tick) => (tick < calm / 2 ? 0 : 1), {
        seed,
        ticks: 2 * longest + 1,
      })[0]
      expect(roused).toBe(calm)
    }
  })

  test("the next breath takes the new energy", () => {
    const calm = firstBreath(0)
    const [first, second] = breaths((tick) => (tick < calm / 2 ? 0 : 1), {
      ticks: 3 * longest,
    })
    expect(first).toBe(calm)
    expect(second).toBeLessThan(calm)
  })

  test.each([-1, -0.35, 0.3, 0.6, 1])(
    "at energy %d every breath stays within the bounds and its period still varies",
    (energy) => {
      const lengths = breaths(() => energy, { ticks: 600 * tickHz })
      for (const length of lengths) {
        expect(length).toBeGreaterThanOrEqual(shortest)
        expect(length).toBeLessThanOrEqual(longest)
      }
      expect(new Set(lengths).size).toBeGreaterThan(10)
    }
  )

  test("at energy 0 every breath keeps its drawn period", () => {
    const lengths = breaths(() => 0, { ticks: 600 * tickHz })
    const min = msToTicks(breathingDefaults.minPeriodMs, tickHz)
    const max = msToTicks(breathingDefaults.maxPeriodMs, tickHz)
    for (const length of lengths) {
      expect(length).toBeGreaterThanOrEqual(min)
      expect(length).toBeLessThanOrEqual(max)
    }
    expect(new Set(lengths).size).toBeGreaterThan(10)
  })

  test("the same seed and affect give the same breaths", () => {
    const energyAt = (tick: number) => Math.sin(tick / 500) * 0.8
    expect(breaths(energyAt, { seed: 4 })).toEqual(
      breaths(energyAt, { seed: 4 })
    )
    expect(breaths(energyAt, { seed: 4 })).not.toEqual(
      breaths(energyAt, { seed: 5 })
    )
  })
})

describe("breathing's bounds can be tuned, not switched off", () => {
  const load = (breathing: Partial<BreathingOptions>) =>
    createState({ behaviors: [], breathing }, { seed: 1, tickHz })

  test.each([
    ["a zero period", { minPeriodMs: 0 }],
    ["a minimum above the maximum", { minPeriodMs: 5000, maxPeriodMs: 4000 }],
    ["no inhale", { inhaleShare: 0 }],
    ["no exhale", { inhaleShare: 1 }],
    ["no depth", { minDepth: 0 }],
    ["a depth that never varies", { minDepth: 1 }],
    ["no energy gain", { energyGain: 0 }],
    ["an infinite energy gain", { energyGain: Infinity }],
    ["a shortest period above the draw's minimum", { shortestPeriodMs: 3600 }],
    ["a longest period below the draw's maximum", { longestPeriodMs: 4400 }],
    ["a longest period with no end", { longestPeriodMs: Infinity }],
    ["a shortest period with no start", { shortestPeriodMs: -Infinity }],
    [
      "a drawn period with no end",
      { maxPeriodMs: Infinity, longestPeriodMs: Infinity },
    ],
  ])("rejects %s", (_, options) => {
    expect(() => load(options)).toThrow(RangeError)
  })

  test("accepts a tuned period", () => {
    expect(() =>
      load({
        minPeriodMs: 2000,
        maxPeriodMs: 2500,
        shortestPeriodMs: 1500,
      })
    ).not.toThrow()
  })
})
