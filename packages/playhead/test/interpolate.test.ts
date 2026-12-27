import { describe, expect, test } from "vitest"
import { interpolate } from "../src/index.ts"

describe("linear interpolation", () => {
  test("lands exactly on each frame, from 2 to 1e-17", () => {
    expect(interpolate("linear", 2, 1e-17, 0)).toBe(2)
    expect(interpolate("linear", 2, 1e-17, 1)).toBe(1e-17)
  })
})
