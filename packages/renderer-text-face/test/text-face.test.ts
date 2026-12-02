import { describe, expect, test } from "vitest"
import { createTextFaceRenderer, textFace } from "../src/index.ts"

const face = (channels: Record<string, number>) =>
  textFace({ tick: 0, channels })

describe("the text face", () => {
  test.each([
    [1, "   (◕‿◕)   "],
    [0.8, "   (◒‿◒)   "],
    [0.3, "   (◒‿◒)   "],
    [0.2, "   (-‿-)   "],
  ])("shows eye openness %d", (eyeOpenness, expected) => {
    expect(face({ "body.eyeOpenness": eyeOpenness, "body.breath": 0 })).toBe(
      expected
    )
  })

  test.each([
    [0.1, "   (◕‿◕)   "],
    [0.2, "  ( ◕‿◕ )  "],
    [0.5, "  ( ◕‿◕ )  "],
    [0.8, " (  ◕‿◕  ) "],
    [1, " (  ◕‿◕  ) "],
    [1.2, "(   ◕‿◕   )"],
  ])("swells with breath %d", (breath, expected) => {
    expect(face({ "body.eyeOpenness": 1, "body.breath": breath })).toBe(
      expected
    )
  })

  test.each([
    [0, "   (◕‿◕)   "],
    [0.29, "   (◕‿◕)   "],
    [0.3, "   (◕o◕)   "],
    [0.69, "   (◕o◕)   "],
    [0.7, "   (◕O◕)   "],
    [1, "   (◕O◕)   "],
  ])("shows mouth openness %d", (mouthOpenness, expected) => {
    expect(face({ "body.mouthOpenness": mouthOpenness })).toBe(expected)
  })

  test("shows a yawn as shut eyes and a wide mouth", () => {
    expect(face({ "body.eyeOpenness": 0.1, "body.mouthOpenness": 1 })).toBe(
      "   (-O-)   "
    )
  })

  test("keeps one width, so a redraw leaves nothing behind", () => {
    const widths = new Set(
      [0, 0.2, 0.4, 0.6, 0.8, 1, 1.5, 2].flatMap((breath) =>
        [0, 0.5, 1].map(
          (open) =>
            face({
              "body.breath": breath,
              "body.eyeOpenness": open,
              "body.mouthOpenness": open,
            }).length
        )
      )
    )
    expect(widths).toEqual(new Set([11]))
  })

  test("shows an open, resting face when it gets none of its channels", () => {
    expect(face({ "affect.mood": 0.3 })).toBe("   (◕‿◕)   ")
  })
})

describe("the text-face renderer", () => {
  test("writes only when the face changes", () => {
    const written: string[] = []
    const renderer = createTextFaceRenderer((text) => written.push(text))
    for (const [tick, breath] of [0, 0.1, 0.2, 0.4, 0.5].entries()) {
      renderer.render({ tick, channels: { "body.breath": breath } })
    }
    expect(written).toEqual(["   (◕‿◕)   ", "  ( ◕‿◕ )  "])
  })
})
