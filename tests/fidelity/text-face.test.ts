import type { Frame } from "@openpet/contract"
import {
  blink,
  blinkDefaults,
  breathing,
  breathingDefaults,
  gaze,
  gazeDefaults,
  sigh,
  yawn,
} from "@openpet/behaviors"
import { attentionDefaults, msToTicks } from "@openpet/core"
import { textFace } from "@openpet/renderer-text-face"
import { record } from "@openpet/testing"
import { beforeAll, describe, expect, test } from "vitest"

const tickHz = 60
const shortestReadable = msToTicks(100, tickHz)
const creature = {
  behaviors: [
    breathing(),
    blink({ gazeShiftThreshold: 0.73 }),
    gaze(),
    sigh(),
    yawn(),
  ],
}

const faceAt = (breath: number) =>
  textFace({ tick: 0, timeMs: 0, channels: { "face.breath": breath } })
const maxDoubleGap = msToTicks(blinkDefaults.doubleGapMaxMs, tickHz)
const closeTicks = msToTicks(blinkDefaults.closeMs, tickHz)
const openTicks = msToTicks(blinkDefaults.openMs, tickHz)
const blinkLength = closeTicks + openTicks

/** Shut eyes over a closed mouth, whatever its curve: a yawn's mouth is open. */
const blinking = (face: string) => /-[‿_⁀]-/.test(face)

/** A yawn already shows the eyes shut, so a blink inside it shows as the yawn. */
const yawning = (face: string) => /-[oO]-/.test(face)

function runsWhere<T>(items: readonly T[], hit: (item: T) => boolean) {
  const runs: number[][] = []
  items.forEach((item, i) => {
    if (!hit(item)) return
    if (i > 0 && hit(items[i - 1]!)) runs.at(-1)!.push(i)
    else runs.push([i])
  })
  return runs
}

describe.each([1, 2, 3])("the text face over ten minutes, seed %i", (seed) => {
  let frames: readonly Frame[]
  let faces: string[]
  const eyesAt = (tick: number) => frames[tick]!.channels["face.eyeOpenness"]!
  const breathAt = (tick: number) => frames[tick]!.channels["face.breath"]!
  let breaths: number[][]
  let shut: number[]
  let blinks: number[]
  const runAround = (tick: number, runs: number[][]) =>
    runs.find((run) => run.includes(tick))!
  let notOpen: number[][]
  let engineRuns: number[][]
  const duringSigh = (tick: number) =>
    runAround(tick, engineRuns).length >= blinkLength
  let shownBlinks: number[][]
  let showingABlink: number[]
  beforeAll(() => {
    frames = record(creature, { seed, seconds: 600, tickHz }).frames
    faces = frames.map(textFace)
    // The recording can end a few ticks into a breath.
    breaths = runsWhere(
      frames,
      (frame) => frame.channels["face.breath"]! > 0
    ).slice(0, -1)

    // Only a blink reaches 0; a sigh droops the eyes and a yawn stops short of shut.
    shut = faces.flatMap((_, tick) => (eyesAt(tick) === 0 ? [tick] : []))
    blinks = shut.filter((tick) => !yawning(faces[tick]!))
    notOpen = runsWhere(faces, (face) => !face.includes("◕"))
    engineRuns = runsWhere(
      frames,
      (frame) => frame.channels["face.eyeOpenness"]! < 1
    )
    shownBlinks = runsWhere(faces, blinking)
    /** A blink that ends after a yawn's mouth closes shows as the yawn, then as a blink. */
    showingABlink = shut.filter((tick) =>
      faces.slice(tick - closeTicks + 1, tick + openTicks + 1).some(blinking)
    )
  })

  test("shows every blink the engine sends, including during a sigh, and inside a yawn as the yawn", () => {
    expect(blinks.some(duringSigh)).toBe(true)
    for (const tick of shut.filter((tick) => yawning(faces[tick]!))) {
      expect(frames[tick]!.channels["face.mouthOpenness"]).toBeGreaterThan(0)
    }
    expect(shownBlinks).toHaveLength(showingABlink.length)
    for (const tick of blinks) expect(blinking(faces[tick]!)).toBe(true)
  })

  test("shows both blinks of every double blink apart", () => {
    const doubles = blinks.filter(
      (tick, i) => i > 0 && tick - blinks[i - 1]! <= maxDoubleGap
    )
    expect(doubles.length).toBeGreaterThan(0)
    const shown = new Set(blinks.map((tick) => runAround(tick, shownBlinks)))
    expect(shown.size).toBe(blinks.length)
  })

  test("shows each blink long enough to read", () => {
    for (const tick of blinks) {
      expect(runAround(tick, notOpen).length).toBeGreaterThanOrEqual(
        shortestReadable
      )
    }
  })

  test("keeps a blink outside a sigh within the engine's blink", () => {
    for (const tick of blinks.filter((tick) => !duringSigh(tick))) {
      const shown = runAround(tick, notOpen)
      const sent = runAround(tick, engineRuns)
      expect(shown[0]).toBeGreaterThanOrEqual(sent[0]!)
      expect(shown.at(-1)).toBeLessThanOrEqual(sent.at(-1)!)
    }
  })

  test("shows every yawn with the eyes shut and the mouth wide, long enough to read", () => {
    const yawns = runsWhere(
      frames,
      (frame) => frame.channels["face.mouthOpenness"]! > 0
    )
    expect(yawns.length).toBeGreaterThan(0)
    for (const run of yawns) {
      const shown = run.filter((tick) => faces[tick]!.includes("-O-"))
      expect(shown.length).toBeGreaterThanOrEqual(shortestReadable)
    }
  })

  test("shows breathing at the smallest depth", () => {
    expect(faceAt(breathingDefaults.minDepth)).not.toBe(faceAt(0))
  })

  test("shows every breath the engine sends, long enough to read", () => {
    for (const run of breaths) {
      const swollen = run.filter((tick) => faceAt(breathAt(tick)) !== faceAt(0))
      expect(swollen.length).toBeGreaterThanOrEqual(shortestReadable)
    }
  })

  test("shows the depth varying from breath to breath", () => {
    const peaks = breaths.map((run) => faceAt(Math.max(...run.map(breathAt))))
    expect(new Set(peaks).size).toBeGreaterThan(1)
  })
})

describe.each([1, 2, 3])(
  "sighs on the text face over an hour, seed %i",
  (seed) => {
    const hour = (behaviors: typeof creature.behaviors) =>
      record({ behaviors }, { seed, seconds: 3600, tickHz }).frames
    let frames: readonly Frame[]
    let breathAlone: number[]
    let breath: number[]
    let sighs: number[][]
    beforeAll(() => {
      frames = hour(creature.behaviors)
      breathAlone = hour([breathing()]).map(
        (frame) => frame.channels["face.breath"]!
      )
      breath = frames.map((frame) => frame.channels["face.breath"]!)
      sighs = runsWhere(
        breath.map((value, tick) => value - breathAlone[tick]!),
        (added) => added !== 0
      )
    })
    const topSwell = faceAt(2)

    test("shows every sigh with the eyes drooping, long enough to read", () => {
      expect(sighs.length).toBeGreaterThan(0)
      for (const run of sighs) {
        const shown = run.filter((tick) =>
          textFace(frames[tick]!).includes("◒")
        )
        expect(shown.length).toBeGreaterThanOrEqual(shortestReadable)
      }
    })

    test("swells to the top only for a sigh, and for most sighs", () => {
      expect(breathAlone.some((value) => faceAt(value) === topSwell)).toBe(
        false
      )
      const topped = sighs.filter((run) =>
        run.some((tick) => faceAt(breath[tick]!) === topSwell)
      )
      expect(topped.length).toBeGreaterThan(sighs.length / 2)
    })
  }
)

test("shows the mouth curve the frames send on every closed mouth", () => {
  for (let curve = -1; curve <= 1; curve += 0.01) {
    for (const openness of [0, 0.29, 0.3, 1]) {
      const mouth = textFace({
        tick: 0,
        timeMs: 0,
        channels: { "face.mouthCurve": curve, "face.mouthOpenness": openness },
      })[6]
      const expected =
        openness >= 0.3
          ? openness >= 0.7
            ? "O"
            : "o"
          : curve >= 0.25
            ? "‿"
            : curve <= -0.25
              ? "⁀"
              : "_"
      expect(mouth, `curve ${curve}, openness ${openness}`).toBe(expected)
    }
  }
})

test("never flickers while a look is held: around every place attention uses, a dart keeps the face in one position", () => {
  const { user, work, away } = attentionDefaults
  const places = [user.x, work.x, -work.x, ...away.x, ...away.x.map((x) => -x)]
  for (const x of places) {
    const at = (dx: number) =>
      textFace({ tick: 0, timeMs: 0, channels: { "face.gazeX": x + dx } })
    expect(at(-gazeDefaults.dartRadius)).toBe(at(0))
    expect(at(gazeDefaults.dartRadius)).toBe(at(0))
  }
})
