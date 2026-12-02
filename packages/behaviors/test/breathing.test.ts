import { describe, expect, test } from "vitest"
import { breathing } from "../src/index.ts"

describe("breathing's bounds can be tuned, not switched off", () => {
  test.each([
    ["a zero period", { minPeriodMs: 0 }],
    ["a minimum above the maximum", { minPeriodMs: 5000, maxPeriodMs: 4000 }],
    ["no inhale", { inhaleShare: 0 }],
    ["no exhale", { inhaleShare: 1 }],
    ["no depth", { minDepth: 0 }],
    ["a depth that never varies", { minDepth: 1 }],
  ])("rejects %s", (_, options) => {
    expect(() => breathing(options)).toThrow()
  })

  test("accepts a tuned period", () => {
    expect(() =>
      breathing({ minPeriodMs: 2000, maxPeriodMs: 2500 })
    ).not.toThrow()
  })
})
