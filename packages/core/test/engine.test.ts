import { describe, expect, test } from "vitest"
import {
  createState,
  nextRandom,
  randomInt,
  step,
  type Behavior,
  type Creature,
} from "../src/index.ts"

function draws(seed: number, count: number) {
  const values: number[] = []
  for (let i = 0; i < count; i++) {
    const next = nextRandom(seed)
    values.push(next.value)
    seed = next.seed
  }
  return values
}

const counter: Behavior<{ seed: number; count: number }> = {
  name: "counter",
  channels: { "body.count": { range: [0, Infinity] } },
  init: (seed) => ({ seed, count: 0 }),
  step: (state) => ({
    state: { ...state, count: state.count + 1 },
    values: { "body.count": state.count },
  }),
}

function noiseNamed(name: string): Behavior<{ seed: number }> {
  return {
    name,
    channels: { [`body.${name}`]: { range: [0, 1] } },
    init: (seed) => ({ seed }),
    step: (state) => {
      const { value, seed } = nextRandom(state.seed)
      return { state: { seed }, values: { [`body.${name}`]: value } }
    },
  }
}

const noise = noiseNamed("noise")

function run(creature: Creature, seed: number, ticks: number) {
  let state = createState(creature, { seed, tickHz: 60 })
  const frames = []
  for (let i = 0; i < ticks; i++) {
    const next = step(creature, state)
    frames.push(next.frame)
    state = next.state
  }
  return frames
}

describe("seeded randomness", () => {
  test("the same seed draws the same values", () => {
    expect(draws(42, 100)).toEqual(draws(42, 100))
  })

  test("a different seed draws different values", () => {
    expect(draws(42, 10)).not.toEqual(draws(43, 10))
  })

  test("values stay in [0, 1)", () => {
    for (const value of draws(1, 10_000)) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(1)
    }
  })

  test("random integers cover both bounds and nothing outside", () => {
    const seen = new Set<number>()
    let seed = 5
    for (let i = 0; i < 1000; i++) {
      const next = randomInt(seed, 3, 6)
      seen.add(next.value)
      seed = next.seed
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6])
  })
})

describe("the engine step", () => {
  test("frames carry consecutive integer ticks from zero", () => {
    expect(run({ behaviors: [counter] }, 1, 4).map((f) => f.tick)).toEqual([
      0, 1, 2, 3,
    ])
  })

  test("the same seed gives the same frames", () => {
    const creature = { behaviors: [counter, noise] }
    expect(run(creature, 9, 50)).toEqual(run(creature, 9, 50))
  })

  test("behavior order never changes the frames", () => {
    expect(run({ behaviors: [counter, noise] }, 9, 50)).toEqual(
      run({ behaviors: [noise, counter] }, 9, 50)
    )
  })

  test("adding a behavior never shifts another behavior's draws", () => {
    const channel = (creature: Creature) =>
      run(creature, 9, 50).map((frame) => frame.channels["body.noise"])
    expect(channel({ behaviors: [noiseNamed("other"), noise] })).toEqual(
      channel({ behaviors: [noise] })
    )
  })

  test("two behaviors of one kind draw different values", () => {
    const [frame] = run({ behaviors: [noiseNamed("a"), noiseNamed("b")] }, 9, 1)
    expect(frame!.channels["body.a"]).not.toBe(frame!.channels["body.b"])
  })

  test("a step leaves its input state untouched", () => {
    const creature = { behaviors: [counter, noise] }
    const state = createState(creature, { seed: 3, tickHz: 60 })
    const before = structuredClone(state)
    step(creature, state)
    expect(state).toEqual(before)
  })

  test("two behaviors writing one channel are rejected", () => {
    const twin = { ...counter, name: "twin" }
    expect(() =>
      createState({ behaviors: [counter, twin] }, { seed: 1, tickHz: 60 })
    ).toThrow(/body.count/)
  })

  test("two behaviors with one name are rejected", () => {
    const other = { ...noise, name: "counter" }
    expect(() =>
      createState({ behaviors: [counter, other] }, { seed: 1, tickHz: 60 })
    ).toThrow(/counter/)
  })
})
