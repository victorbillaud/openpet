import { describe, expect, test } from "vitest"
import { faceProfile } from "../src/index.ts"

describe("the face profile", () => {
  test("is frozen all the way down, so no part can change the engine's metadata", () => {
    expect(Object.isFrozen(faceProfile)).toBe(true)
    expect(Object.isFrozen(faceProfile.channels)).toBe(true)
    for (const meta of Object.values(faceProfile.channels)) {
      expect(Object.isFrozen(meta)).toBe(true)
      expect(Object.isFrozen(meta.range)).toBe(true)
    }
  })

  test("throws when a renderer tries to widen a range", () => {
    const range = faceProfile.channels["face.breath"]
      .range as unknown as number[]
    expect(() => {
      range[1] = 0.3
    }).toThrow(TypeError)
  })
})
