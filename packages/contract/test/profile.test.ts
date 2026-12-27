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
})

test.each(["face.gazeX", "face.gazeY"] as const)(
  "%s runs from −1 to 1, adds and rests at 0, straight ahead",
  (channel) => {
    expect(faceProfile.channels[channel]).toEqual({
      range: [-1, 1],
      blend: "add",
      interpolation: "linear",
    })
  }
)
