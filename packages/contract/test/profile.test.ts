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

test("the mouth curve runs from a frown at −1 to a smile at 1, adds and rests at 0", () => {
  expect(faceProfile.channels["face.mouthCurve"]).toEqual({
    range: [-1, 1],
    blend: "add",
    interpolation: "linear",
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
