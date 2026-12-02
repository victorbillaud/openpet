import { describe, expect, test } from "vitest"
import { blink } from "../src/index.ts"

describe("blink's bounds can be tuned, not switched off", () => {
  test.each([
    ["a zero interval", { minIntervalMs: 0 }],
    ["a minimum above the maximum", { minIntervalMs: 7000 }],
    ["an instant close", { closeMs: 0 }],
    ["an instant open", { openMs: 0 }],
    ["an interval shorter than a blink", { minIntervalMs: 100 }],
  ])("rejects %s", (_, options) => {
    expect(() => blink(options)).toThrow()
  })

  test("accepts tuned bounds", () => {
    expect(() =>
      blink({ minIntervalMs: 1000, maxIntervalMs: 9000 })
    ).not.toThrow()
  })
})
