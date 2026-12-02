import { describe, expect, test } from "vitest"
import { blink } from "../src/index.ts"

describe("blink's bounds can be tuned, not switched off", () => {
  test.each([
    ["a zero interval", { minIntervalMs: 0 }],
    ["a minimum above the maximum", { minIntervalMs: 7000 }],
    ["an instant close", { closeMs: 0 }],
    ["an instant open", { openMs: 0 }],
    ["an interval shorter than a blink", { minIntervalMs: 100 }],
    ["no double blinks", { doubleChance: 0 }],
    ["only double blinks", { doubleChance: 1 }],
    ["a double blink gap no longer than a blink", { doubleGapMinMs: 150 }],
    ["a double blink gap as long as an interval", { doubleGapMaxMs: 2000 }],
    [
      "a double blink gap minimum above its maximum",
      { doubleGapMinMs: 400, doubleGapMaxMs: 300 },
    ],
  ])("rejects %s", (_, options) => {
    expect(() => blink(options)).toThrow()
  })

  test("accepts tuned bounds", () => {
    expect(() =>
      blink({ minIntervalMs: 1000, maxIntervalMs: 9000 })
    ).not.toThrow()
  })
})
