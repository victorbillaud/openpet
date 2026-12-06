import { describe, expect, test } from "vitest"
import { createTextFaceRenderer, textFace } from "../src/index.ts"

const face = (channels: Record<string, number>) =>
  textFace({ tick: 0, timeMs: 0, channels })

describe("the text face", () => {
  test.each([
    [1, "   ( ◕_◕ )   "],
    [0.8, "   ( ◒_◒ )   "],
    [0.3, "   ( ◒_◒ )   "],
    [0.2, "   ( -_- )   "],
  ])("shows eye openness %d", (eyeOpenness, expected) => {
    expect(face({ "face.eyeOpenness": eyeOpenness, "face.breath": 0 })).toBe(
      expected
    )
  })

  test.each([
    [0.1, "   ( ◕_◕ )   "],
    [0.2, "  (  ◕_◕  )  "],
    [0.5, "  (  ◕_◕  )  "],
    [0.8, " (   ◕_◕   ) "],
    [1, " (   ◕_◕   ) "],
    [1.2, "(    ◕_◕    )"],
  ])("swells with breath %d", (breath, expected) => {
    expect(face({ "face.eyeOpenness": 1, "face.breath": breath })).toBe(
      expected
    )
  })

  test.each([
    [0, "   ( ◕_◕ )   "],
    [0.29, "   ( ◕_◕ )   "],
    [0.3, "   ( ◕o◕ )   "],
    [0.69, "   ( ◕o◕ )   "],
    [0.7, "   ( ◕O◕ )   "],
    [1, "   ( ◕O◕ )   "],
  ])("shows mouth openness %d", (mouthOpenness, expected) => {
    expect(face({ "face.mouthOpenness": mouthOpenness })).toBe(expected)
  })

  test.each([
    [-1, "   ( ◕⁀◕ )   "],
    [-0.25, "   ( ◕⁀◕ )   "],
    [-0.24, "   ( ◕_◕ )   "],
    [0, "   ( ◕_◕ )   "],
    [0.24, "   ( ◕_◕ )   "],
    [0.25, "   ( ◕‿◕ )   "],
    [1, "   ( ◕‿◕ )   "],
  ])("shows mouth curve %d on a closed mouth", (mouthCurve, expected) => {
    expect(face({ "face.mouthCurve": mouthCurve })).toBe(expected)
  })

  test.each([-1, 1])(
    "shows an open mouth whatever its curve, here %d",
    (mouthCurve) => {
      expect(
        face({ "face.mouthCurve": mouthCurve, "face.mouthOpenness": 0.3 })
      ).toBe("   ( ◕o◕ )   ")
    }
  )

  test("shows a yawn as shut eyes and a wide mouth", () => {
    expect(face({ "face.eyeOpenness": 0.1, "face.mouthOpenness": 1 })).toBe(
      "   ( -O- )   "
    )
  })

  test("keeps one width, so a redraw leaves nothing behind", () => {
    const widths = new Set(
      [0, 0.2, 0.4, 0.6, 0.8, 1, 1.5, 2].flatMap((breath) =>
        [0, 0.5, 1].map(
          (open) =>
            face({
              "face.breath": breath,
              "face.eyeOpenness": open,
              "face.mouthCurve": open * 2 - 1,
              "face.mouthOpenness": open,
            }).length
        )
      )
    )
    expect(widths).toEqual(new Set([13]))
  })

  test.each([
    [-1, "   (◕_◕  )   "],
    [-0.34, "   (◕_◕  )   "],
    [-0.33, "   ( ◕_◕ )   "],
    [0, "   ( ◕_◕ )   "],
    [0.33, "   ( ◕_◕ )   "],
    [0.34, "   (  ◕_◕)   "],
    [1, "   (  ◕_◕)   "],
  ])(
    "moves the eyes and mouth by gaze x %d, to the viewer's right when positive",
    (gazeX, expected) => {
      expect(face({ "face.gazeX": gazeX })).toBe(expected)
    }
  )

  test("moves with gaze inside a swollen face too", () => {
    expect(face({ "face.breath": 1.2, "face.gazeX": 1 })).toBe("(     ◕_◕   )")
  })

  test("ignores gaze y", () => {
    for (const gazeY of [-1, 0, 1]) {
      expect(face({ "face.gazeX": 0.5, "face.gazeY": gazeY })).toBe(
        "   (  ◕_◕)   "
      )
    }
  })

  test("keeps one width over gaze too", () => {
    const widths = new Set(
      [-1, -0.34, 0, 0.34, 1].flatMap((gazeX) =>
        [0, 0.5, 1, 2].flatMap((breath) =>
          [0, 0.5, 1].map(
            (open) =>
              face({
                "face.gazeX": gazeX,
                "face.breath": breath,
                "face.eyeOpenness": open,
                "face.mouthCurve": open * 2 - 1,
                "face.mouthOpenness": open,
              }).length
          )
        )
      )
    )
    expect(widths).toEqual(new Set([13]))
  })

  test("shows an open, resting face when it gets none of its channels", () => {
    expect(face({ "affect.mood": 0.3 })).toBe("   ( ◕_◕ )   ")
  })
})

describe("the text-face renderer", () => {
  test("declares the face channels it draws: gaze x, not gaze y", () => {
    expect(createTextFaceRenderer(() => {}).capabilities).toEqual({
      channels: [
        "face.breath",
        "face.eyeOpenness",
        "face.mouthCurve",
        "face.mouthOpenness",
        "face.gazeX",
      ],
    })
  })

  test("writes only when the face changes", () => {
    const written: string[] = []
    const renderer = createTextFaceRenderer((text) => written.push(text))
    for (const [tick, breath] of [0, 0.1, 0.2, 0.4, 0.5].entries()) {
      renderer.render({
        tick,
        timeMs: (tick * 1000) / 60,
        channels: { "face.breath": breath },
      })
    }
    expect(written).toEqual(["   ( ◕_◕ )   ", "  (  ◕_◕  )  "])
  })
})
