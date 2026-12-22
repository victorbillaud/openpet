import type { Frame } from "@openpet/contract"
import { blink, breathing, gaze, sigh, yawn } from "@openpet/behaviors"
import { presentationDelayMs } from "@openpet/contract"
import { createRuntime } from "@openpet/core"
import { createCanvasRenderer } from "@openpet/renderer-canvas"
import { record } from "@openpet/testing"
import { beforeAll, describe, expect, test } from "vitest"
import {
  drawings,
  fakeContext,
  valuesOf,
} from "../../packages/renderer-canvas/test/fake-context.ts"

const tickHz = 60
const tickMs = 1000 / tickHz
/** How far the playhead trails the present at steady state, in ticks. */
const delayTicks = presentationDelayMs / tickMs
const creature = {
  behaviors: [breathing(), blink(), gaze(), sigh(), yawn()],
  blink: { gazeShiftThreshold: 0.73 },
}
const faceChannels = [
  "face.breath",
  "face.eyeOpenness",
  "face.mouthOpenness",
  "face.gazeX",
  "face.gazeY",
] as const

/**
 * Runs the creature on a display that refreshes at `displayHz`, a little
 * unevenly: each refresh advances the runtime, then draws. No refresh happens
 * during a stall. A second canvas gets a breath that rises with the tick, so
 * its drawn breath tells where the playhead is. Gives each drawn face with the
 * time it was drawn and the playhead's position.
 */
function show(
  seed: number,
  seconds: number,
  displayHz: number,
  stall?: { readonly from: number; readonly ms: number }
) {
  let time = 0
  let pending: (() => void)[] = []
  const face = fakeContext()
  const ruler = fakeContext()
  const clock = {
    now: () => time,
    requestFrame: (draw: () => void) => pending.push(draw),
  }
  const canvas = createCanvasRenderer({ context: face.context, ...clock })
  const playhead = createCanvasRenderer({ context: ruler.context, ...clock })
  const runtime = createRuntime({
    creature,
    seed,
    renderers: [
      canvas,
      {
        contract: 1,
        render: (frame, events) =>
          playhead.render(
            { ...frame, channels: { "face.breath": frame.tick / 1e5 } },
            events
          ),
      },
    ],
  })
  const times: number[] = []
  const refreshMs = 1000 / displayHz
  for (let refresh = 0; refresh * refreshMs <= seconds * 1000; refresh++) {
    time = refresh * refreshMs + (refresh % 5) * 0.05
    if (stall && time > stall.from && time < stall.from + stall.ms) continue
    runtime.advance(time)
    const before = face.calls.length
    const due = pending
    pending = []
    for (const draw of due) draw()
    if (face.calls.length > before) times.push(time)
  }
  const positions = drawings(ruler.calls).map(
    (drawn) => valuesOf(drawn)["face.breath"] * 1e5
  )
  return drawings(face.calls).map((drawn, i) => ({
    time: times[i]!,
    position: positions[i]!,
    ...valuesOf(drawn),
  }))
}

function runsWhere<T>(items: readonly T[], hit: (item: T) => boolean) {
  const runs: number[][] = []
  items.forEach((item, i) => {
    if (!hit(item)) return
    if (i > 0 && hit(items[i - 1]!)) runs.at(-1)!.push(i)
    else runs.push([i])
  })
  return runs
}

const eyesOf = (frame: Frame) => frame.channels["face.eyeOpenness"]!

describe.each([
  [30, 1],
  [60, 1],
  [60, 2],
  [60, 3],
  [144, 1],
])("the canvas face over ten minutes at %i Hz, seed %i", (displayHz, seed) => {
  let frames: readonly Frame[]
  let shown: ReturnType<typeof show>
  beforeAll(() => {
    frames = record(creature, { seed, seconds: 600, tickHz }).frames
    shown = show(seed, 600, displayHz).filter(
      ({ position }) => position > 0 && position < frames.length - 1
    )
  })

  test("draws each sent value at the playhead, interpolated and nothing else", () => {
    for (const drawn of shown) {
      const from = Math.floor(drawn.position)
      const t = drawn.position - from
      for (const channel of faceChannels) {
        const a = frames[from]!.channels[channel]!
        const b = frames[from + 1]!.channels[channel]!
        expect(drawn[channel]).toBeCloseTo(a * (1 - t) + b * t, 4)
      }
    }
  })

  test("draws engine time at that time plus the presentation delay, never earlier", () => {
    for (const { time, position } of shown) {
      expect(time / tickMs - position).toBeCloseTo(delayTicks, 3)
    }
  })

  test("draws the eyes where gaze sends them, to either side", () => {
    const xs = shown.map((values) => values["face.gazeX"])
    expect(Math.min(...xs)).toBeLessThan(-0.4)
    expect(Math.max(...xs)).toBeGreaterThan(0.4)
  })

  test("moves the playhead at the display's pace, never holding or rushing", () => {
    for (let i = 1; i < shown.length; i++) {
      const stride = shown[i]!.position - shown[i - 1]!.position
      const elapsed = (shown[i]!.time - shown[i - 1]!.time) / tickMs
      expect(stride).toBeCloseTo(elapsed, 3)
    }
  })

  test("draws every time the eyes shut", () => {
    const shut = (eyes: number) => eyes < 0.3
    const sent = runsWhere(frames.map(eyesOf), shut)
    const drawn = runsWhere(
      shown.map((values) => values["face.eyeOpenness"]),
      shut
    )
    expect(sent.length).toBeGreaterThan(100)
    expect(drawn).toHaveLength(sent.length)
  })

  test("draws every yawn with the mouth wide", () => {
    const yawns = runsWhere(
      frames,
      (frame) => frame.channels["face.mouthOpenness"]! > 0
    )
    expect(yawns.length).toBeGreaterThan(0)
    for (const run of yawns) {
      const widest = Math.max(
        ...shown
          .filter(({ position }) => run.includes(Math.round(position)))
          .map((values) => values["face.mouthOpenness"])
      )
      expect(widest).toBeGreaterThan(0.99)
    }
  })
})

describe.each([
  [60, 1],
  [60, 2],
  [60, 3],
  [144, 1],
])("a stall over a whole blink at %i Hz, seed %i", (displayHz, seed) => {
  let frames: readonly Frame[]
  let closed: number
  let stall: { from: number; ms: number }
  let shown: ReturnType<typeof show>
  beforeAll(() => {
    frames = record(creature, { seed, seconds: 30, tickHz }).frames
    const closedTicks = frames.flatMap((frame, tick) =>
      eyesOf(frame) === 0 ? [tick] : []
    )
    // A blink with no other blink for a second after it.
    closed = closedTicks.find(
      (tick, i) => (closedTicks[i + 1] ?? Infinity) - tick > tickHz
    )!
    stall = { from: (closed - 12) * tickMs, ms: 400 }
    shown = show(seed, 30, displayHz, stall)
  })

  test("the stall spans the whole blink", () => {
    const blink = runsWhere(frames.map(eyesOf), (eyes) => eyes < 1).find(
      (run) => run.includes(closed)
    )!
    expect(blink[0]! * tickMs).toBeGreaterThan(stall.from)
    expect((blink.at(-1)! + 1) * tickMs).toBeLessThan(stall.from + stall.ms)
  })

  test("jumps to the present after it and never draws the eyes shut", () => {
    const end = stall.from + stall.ms
    const [first] = shown.filter(({ time }) => time >= end)
    expect(first!.time / tickMs - first!.position).toBeCloseTo(delayTicks, 3)
    const around = shown.filter(
      ({ time }) => time >= stall.from - 100 && time < end + 300
    )
    expect(around.length).toBeGreaterThan(10)
    for (const values of around) {
      expect(values["face.eyeOpenness"]).toBeGreaterThan(0.3)
    }
  })
})

describe.each([
  [30, 400],
  [60, 400],
  [144, 400],
  [30, 1900],
  [60, 1900],
  [144, 1900],
])("at %i Hz, a %i ms stall", (displayHz, ms) => {
  const stall = { from: 5000, ms }
  const end = stall.from + stall.ms
  let shown: ReturnType<typeof show>
  beforeAll(() => {
    shown = show(1, 10, displayHz, stall)
  })
  const lagOf = ({ time, position }: (typeof shown)[number]) =>
    time / tickMs - position

  test("is followed by a draw of the present, and none after it trails the present by more than the presentation delay", () => {
    const after = shown.filter(({ time }) => time >= end)
    expect(after.length).toBeGreaterThan(displayHz)
    expect(lagOf(after[0]!)).toBeCloseTo(delayTicks, 3)
    for (const drawn of after) {
      expect(lagOf(drawn)).toBeLessThanOrEqual(delayTicks + 1e-3)
    }
  })

  test("moves at the display's pace from the first draw after it", () => {
    const after = shown.filter(({ time }) => time >= end)
    for (let i = 1; i < after.length; i++) {
      const stride = after[i]!.position - after[i - 1]!.position
      const elapsed = (after[i]!.time - after[i - 1]!.time) / tickMs
      expect(stride).toBeCloseTo(elapsed, 3)
    }
  })
})

test("a failing canvas renderer is detached and everything else keeps running", () => {
  let pending: (() => void)[] = []
  const { context } = fakeContext()
  const renderer = createCanvasRenderer({
    context,
    now: () => 0,
    requestFrame: (draw) => pending.push(draw),
  })
  const recorded: Frame[] = []
  const errors: unknown[] = []
  const runtime = createRuntime({
    creature,
    seed: 1,
    renderers: [
      renderer,
      { contract: 1, render: (frame) => recorded.push(frame) },
    ],
    onRendererError: (error) => errors.push(error),
  })
  const broken = new Error("lost context")
  context.clearRect = () => {
    throw broken
  }
  for (let refresh = 0; refresh < 60; refresh++) {
    runtime.advance(refresh * tickMs)
    const due = pending
    pending = []
    for (const draw of due) draw()
  }
  expect(errors).toEqual([broken])
  expect(recorded).toEqual(
    record(creature, { seed: 1, seconds: 1, tickHz }).frames
  )
})

test("draws a smile, a neutral mouth and a frown as the frames send them", () => {
  let time = 0
  let pending: (() => void)[] = []
  const { context, calls } = fakeContext()
  const renderer = createCanvasRenderer({
    context,
    now: () => time,
    requestFrame: (draw) => pending.push(draw),
  })
  const sent = [1, 0.4, 0, -0.4, -1].flatMap((curve) =>
    Array<number>(30).fill(curve)
  )
  sent.forEach((curve, tick) => {
    time = tick * tickMs
    renderer.render(
      { tick, timeMs: tick * tickMs, channels: { "face.mouthCurve": curve } },
      []
    )
    const due = pending
    pending = []
    for (const draw of due) draw()
  })
  const drawn = drawings(calls).map((face) => valuesOf(face)["face.mouthCurve"])
  const held = (curve: number) =>
    drawn.filter((value) => Math.abs(value - curve) < 1e-9).length
  for (const curve of [1, 0.4, 0, -0.4, -1]) {
    expect(held(curve)).toBeGreaterThan(20)
  }
  expect(drawn).toEqual([...drawn].sort((a, b) => b - a))
})
