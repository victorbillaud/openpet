import { presentationDelayMs, type Frame } from "@openpet/contract"
import {
  blink,
  breathing,
  gaze,
  lipsync,
  lipsyncDefaults,
  sigh,
  yawn,
} from "@openpet/behaviors"
import {
  attentionDefaults,
  blinkDefaults,
  breathingDefaults,
  createRuntime,
  gazeDefaults,
  msToTicks,
} from "@openpet/core"
import { createTextFaceRenderer, textFace } from "@openpet/renderer-text-face"
import { record } from "@openpet/testing"
import { beforeAll, describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import { fixtureNames, loadFixture, replay } from "../replay/replay.ts"

const tickHz = 60
const tickMs = 1000 / tickHz
const shortestReadable = msToTicks(100, tickHz)
const creature = {
  behaviors: [breathing(), blink(), gaze(), sigh(), yawn()],
  blink: { gazeShiftThreshold: 0.73 },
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
      record({ ...creature, behaviors }, { seed, seconds: 3600, tickHz }).frames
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

type Logged =
  | { readonly at: number; readonly frame: Frame }
  | { readonly at: number; readonly face: string }

/**
 * Runs the creature the way the terminal host does, on a virtual clock: the
 * runtime advances once a tick on a timer, and the text face presents on its
 * own timers. Nothing runs during the stall. After it, every overdue timer
 * runs in the order it fell due, and a timeout under 1 ms waits 1 ms, as in
 * Node. Gives each frame as it arrives and each face as it is written, in
 * order.
 */
function runInTerminal(
  seed: number,
  seconds: number,
  stall: { readonly from: number; readonly ms: number }
): Logged[] {
  let time = 0
  const timers: { at: number; run: () => void }[] = []
  const schedule = (run: () => void, delayMs: number) =>
    timers.push({ at: time + Math.max(1, delayMs), run })
  const logged: Logged[] = []
  const renderer = createTextFaceRenderer(
    (face) => logged.push({ at: time, face }),
    { now: () => time, schedule }
  )
  const runtime = createRuntime({
    creature,
    seed,
    renderers: [
      {
        contract: 1,
        render(frame) {
          logged.push({ at: time, frame })
          renderer.render(frame, [])
        },
      },
    ],
  })
  const advance = () => {
    runtime.advance(time)
    schedule(advance, tickMs)
  }
  advance()
  const stallEnd = stall.from + stall.ms
  for (;;) {
    const next = timers.reduce((first, timer) =>
      timer.at < first.at ? timer : first
    )
    if (next.at > seconds * 1000) break
    timers.splice(timers.indexOf(next), 1)
    const stalled = next.at > stall.from && next.at < stallEnd
    time = Math.max(time, stalled ? stallEnd : next.at)
    next.run()
  }
  return logged
}

describe.each([1, 2, 3])(
  "a stall over a whole blink in the terminal, seed %i",
  (seed) => {
    let frames: readonly Frame[]
    let blink: number[]
    let stall: { from: number; ms: number }
    let logged: Logged[]
    beforeAll(() => {
      frames = record(creature, { seed, seconds: 30, tickHz }).frames
      const eyes = frames.map((frame) => frame.channels["face.eyeOpenness"]!)
      const closedTicks = eyes.flatMap((open, tick) =>
        open === 0 ? [tick] : []
      )
      // A blink with no other blink for a second after it.
      const closed = closedTicks.find(
        (tick, i) => (closedTicks[i + 1] ?? Infinity) - tick > tickHz
      )!
      blink = runsWhere(eyes, (open) => open < 1).find((run) =>
        run.includes(closed)
      )!
      stall = { from: (closed - 12) * tickMs, ms: 400 }
      logged = runInTerminal(seed, 30, stall)
    })

    test("the stall spans the whole blink", () => {
      expect(blink[0]! * tickMs).toBeGreaterThan(stall.from)
      expect((blink.at(-1)! + 1) * tickMs).toBeLessThan(stall.from + stall.ms)
    })

    test("writes one face for the burst, the newest due, and never the blink's shut eyes", () => {
      const end = stall.from + stall.ms
      const arrivals = logged.flatMap((entry) =>
        "frame" in entry ? [entry] : []
      )
      const offset = Math.min(
        ...arrivals.map(({ at, frame }) => at - frame.timeMs)
      )
      const burstAt = logged.findIndex(
        (entry) => "frame" in entry && entry.at === end
      )
      const burst = arrivals
        .filter(({ at }) => at === end)
        .map(({ frame }) => frame)
      expect(burst.some((frame) => blink.includes(frame.tick))).toBe(true)
      // The burst arrives at the stall's end and is presented within a 1 ms timeout.
      const presented = end + 1
      const due = burst.filter(
        (frame) => frame.timeMs + offset + presentationDelayMs <= presented
      )
      const facesOf = (entries: readonly Logged[]) =>
        entries.flatMap((entry) => ("face" in entry ? [entry.face] : []))
      const before = facesOf(logged.slice(0, burstAt)).at(-1)
      const newest = textFace(due.at(-1)!)
      const written = facesOf(
        logged.filter((entry, i) => i > burstAt && entry.at <= presented)
      )
      expect(written).toEqual(newest === before ? [] : [newest])
      const faces = logged.flatMap((entry) =>
        "face" in entry && entry.at >= stall.from && entry.at < end + 300
          ? [entry.face]
          : []
      )
      expect(faces.length).toBeGreaterThan(0)
      expect(faces.filter(blinking)).toEqual([])
    })
  }
)

test("opens the mouth on every syllable lipsync plays, even at the lowest energy, and keeps its parted rest closed", () => {
  const mouthAt = (openness: number) =>
    textFace({
      tick: 0,
      timeMs: 0,
      channels: { "face.mouthOpenness": openness },
    })[6]
  const lips = lipsync()
  for (const role of ["passing", "ending", "emphasized"] as const) {
    let peak = 0
    for (let k = 0; k < 20; k++) {
      const { values } = lips.step(null, {
        tickHz: 60,
        holding: false,
        affect: { pleasantness: 0, energy: -1 },
        attention: { target: "user", x: 0, y: 0 },
        babble: {
          speaking: true,
          syllables: [{ startsIn: -k, ticks: 20, role }],
        },
        breath: 0,
        eyeOpenness: 1,
        gaze: { x: 0, y: 0 },
      })
      peak = Math.max(peak, values["face.mouthOpenness"]!)
    }
    expect(mouthAt(peak), role).toBe("o")
  }
  expect(mouthAt(lipsyncDefaults.parted)).toBe("_")
})

test("shows the mouth curve the frames send on every closed mouth", () => {
  for (let curve = -1; curve <= 1; curve += 0.01) {
    for (const openness of [0, 0.14, 0.15, 1]) {
      const mouth = textFace({
        tick: 0,
        timeMs: 0,
        channels: { "face.mouthCurve": curve, "face.mouthOpenness": openness },
      })[6]
      const expected =
        openness >= 0.15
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

describe.each(fixtureNames().filter((name) => loadFixture(name).text))(
  "the demo creature replaying %s",
  (name) => {
    test("shows an open mouth during every syllable", () => {
      const { frames, events } = replay(demo, loadFixture(name), 7)
      const cancelled = new Set(
        events.flatMap(({ event }) =>
          event.kind === "cancel" ? [event.payload.target] : []
        )
      )
      const open = (frame: Frame) => /[◕◒-][oO][◕◒-]/.test(textFace(frame))
      const syllables = events.flatMap(({ event }) =>
        event.kind === "syllable" && !cancelled.has(event.id) ? [event] : []
      )
      expect(syllables.length).toBeGreaterThan(0)
      for (const { id, timeMs, payload } of syllables) {
        const during = frames.filter(
          (frame) =>
            frame.timeMs >= timeMs && frame.timeMs < timeMs + payload.lengthMs
        )
        expect(during.some(open), id).toBe(true)
      }
    })
  }
)
