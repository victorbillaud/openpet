import { presentationDelayMs, type Frame } from "@openpet/contract"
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
    [0.04, "   ( ◕_◕ )   "],
    [0.14, "   ( ◕_◕ )   "],
    [0.15, "   ( ◕o◕ )   "],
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
        face({ "face.mouthCurve": mouthCurve, "face.mouthOpenness": 0.15 })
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

const tickMs = 1000 / 60
const delay = presentationDelayMs

/** A renderer on a virtual clock, whose timers run when `runUntil` reaches them. */
function setup() {
  let time = 0
  let timers: { at: number; present: () => void }[] = []
  const written: { at: number; face: string }[] = []
  let broken: Error | undefined
  const renderer = createTextFaceRenderer(
    (face) => {
      if (broken) throw broken
      written.push({ at: time, face })
    },
    {
      now: () => time,
      schedule: (present, delayMs) =>
        timers.push({ at: time + delayMs, present }),
    }
  )
  function runUntil(end: number) {
    for (;;) {
      const next = timers.reduce<(typeof timers)[number] | undefined>(
        (first, timer) => (first && first.at <= timer.at ? first : timer),
        undefined
      )
      if (!next || next.at > end) break
      timers = timers.filter((timer) => timer !== next)
      time = Math.max(time, next.at)
      next.present()
    }
    time = end
  }
  /** Hands the renderer frames that arrive together at `at` on its clock. */
  function send(frames: Frame | readonly Frame[], at: number) {
    runUntil(at)
    for (const frame of [frames].flat()) renderer.render(frame, [])
  }
  return {
    renderer,
    written,
    send,
    runUntil,
    breakWrites: (error: Error) => (broken = error),
  }
}

/** The breath cycles through four swells, so each frame's face differs from the last. */
const frameAt = (tick: number): Frame => ({
  tick,
  timeMs: (tick * 1000) / 60,
  channels: { "face.breath": [0, 0.3, 0.8, 1.2][tick % 4]! },
})

describe("the text-face renderer", () => {
  test("declares the face channels it draws, gaze x and not gaze y, and no event", () => {
    expect(createTextFaceRenderer(() => {}).capabilities).toEqual({
      channels: [
        "face.breath",
        "face.eyeOpenness",
        "face.mouthCurve",
        "face.mouthOpenness",
        "face.gazeX",
      ],
      events: [],
    })
  })

  test("writes only when the face changes", () => {
    const { send, runUntil, written } = setup()
    for (const [tick, breath] of [0, 0.1, 0.2, 0.4, 0.5].entries()) {
      const timeMs = tick * tickMs
      send({ tick, timeMs, channels: { "face.breath": breath } }, timeMs)
    }
    runUntil(1000)
    expect(written.map(({ face }) => face)).toEqual([
      "   ( ◕_◕ )   ",
      "  (  ◕_◕  )  ",
    ])
  })

  test("writes each face at its frame's time plus its offset plus the presentation delay, never earlier, while frames arrive unevenly", () => {
    const { send, runUntil, written } = setup()
    const offset = 5
    const frames = Array.from({ length: 300 }, (_, tick) => frameAt(tick))
    let arrived = 0
    for (const frame of frames) {
      arrived = Math.max(
        arrived,
        frame.timeMs + offset + ((frame.tick * 37) % 41)
      )
      send(frame, arrived)
    }
    runUntil(10_000)
    expect(written).toHaveLength(frames.length)
    written.forEach(({ at, face }, i) => {
      expect(face).toBe(textFace(frames[i]!))
      expect(at).toBeCloseTo(frames[i]!.timeMs + offset + delay, 6)
    })
  })

  test("lowers its offset when a frame arrives sooner after its time than the first did", () => {
    const { send, runUntil, written } = setup()
    send(frameAt(0), 30)
    for (let tick = 1; tick <= 12; tick++) {
      send(frameAt(tick), tick * tickMs + 20 + (tick % 3) * 5)
    }
    runUntil(1000)
    expect(written.at(-1)!.face).toBe(textFace(frameAt(12)))
    expect(written.at(-1)!.at).toBeCloseTo(12 * tickMs + 20 + delay, 6)
  })

  test("writes only the newest frame due of a burst", () => {
    const { send, runUntil, written } = setup()
    send(frameAt(0), 0)
    runUntil(509)
    const burst = Array.from({ length: 30 }, (_, i) => frameAt(i + 1))
    send(burst, 509)
    runUntil(509)
    const due = burst.filter((frame) => frame.timeMs + delay <= 509)
    expect(due.length).toBeGreaterThan(20)
    expect(new Set([due[0]!, due.at(-1)!, frameAt(0)].map(textFace)).size).toBe(
      3
    )
    expect(written.slice(1)).toEqual([{ at: 509, face: textFace(due.at(-1)!) }])
  })

  test("a write that throws is thrown from the next render", () => {
    const { send, runUntil, written, breakWrites } = setup()
    send(frameAt(0), 0)
    runUntil(100)
    const broken = new Error("the terminal went away")
    breakWrites(broken)
    send(frameAt(1), 100)
    runUntil(200)
    expect(() => send(frameAt(2), 200)).toThrow(broken)
    expect(written).toHaveLength(1)
  })
})
