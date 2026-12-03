import { describe, expect, test } from "vitest"
import { interpolate } from "../src/index.ts"

describe("linear interpolation", () => {
  test.each([
    [0.1, 0.7],
    [1, 0],
    [0.2588190451, 0.0740740741],
    [2, 1e-17],
  ])("lands exactly on each frame, from %d to %d", (from, to) => {
    expect(interpolate("linear", from, to, 0)).toBe(from)
    expect(interpolate("linear", from, to, 1)).toBe(to)
  })

  test.each([
    [0, 1, 0.5, 0.5],
    [0, 1, 0.25, 0.25],
    [1, 0, 0.25, 0.75],
    [0.5, 2, 0.5, 1.25],
  ])("from %d to %d at %d is %d", (from, to, t, expected) => {
    expect(interpolate("linear", from, to, t)).toBeCloseTo(expected, 12)
  })

  test("moves at a constant rate", () => {
    const steps = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) =>
      interpolate("linear", 0.3, 0.9, t)
    )
    const deltas = steps.slice(1).map((v, i) => v - steps[i]!)
    for (const delta of deltas) expect(delta).toBeCloseTo(0.12, 12)
  })
})
