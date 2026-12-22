import { presentationDelayMs, type Frame } from "@openpet/contract"
import { describe, expect, test } from "vitest"
import { createCanvasRenderer, type FaceValues } from "../src/index.ts"
import { drawings, fakeContext, valuesOf } from "./fake-context.ts"

const tickMs = 1000 / 60
const delay = presentationDelayMs

function setup() {
  let time = 0
  let pending: (() => void)[] = []
  const { context, calls } = fakeContext()
  const renderer = createCanvasRenderer({
    context,
    now: () => time,
    requestFrame: (draw) => pending.push(draw),
  })
  /** Hands the renderer a frame that arrives at `at` on its clock. */
  function send(frame: Frame, at = frame.timeMs) {
    time = at
    renderer.render(frame, [])
  }
  const drawnAt: number[] = []
  /** Runs the draws the renderer asked for, at `at` on its clock. */
  function display(at: number) {
    time = at
    const before = calls.length
    const due = pending
    pending = []
    for (const draw of due) draw()
    if (calls.length > before) drawnAt.push(at)
  }
  const started = () => drawings(calls).length
  const drawn = () => drawings(calls).map(valuesOf)
  return {
    renderer,
    context,
    calls,
    send,
    display,
    started,
    drawn,
    /** The clock time of each draw, since nothing is drawn before it is due. */
    drawnAt: () => drawnAt,
    pending: () => pending.length,
  }
}

/** Breath that rises with the frame's time, so the drawn breath tells the playhead's time. */
const ramp = (tick: number, timeMs = tick * tickMs): Frame => ({
  tick,
  timeMs,
  channels: { "face.breath": timeMs / 1e6 },
})
const timeOf = (values: FaceValues) => values["face.breath"] * 1e6

describe("the canvas renderer", () => {
  test("declares the face channels it draws, gaze included, and no event", () => {
    expect(setup().renderer.capabilities).toEqual({
      channels: [
        "face.breath",
        "face.eyeOpenness",
        "face.mouthCurve",
        "face.mouthOpenness",
        "face.gazeX",
        "face.gazeY",
      ],
      events: [],
    })
  })

  test("draws a frame without gaze exactly as one looking straight ahead", () => {
    const channels = { "face.breath": 0.4, "face.eyeOpenness": 0.7 }
    const drawnFor = (extra: Record<string, number>) => {
      const { send, display, calls } = setup()
      send({ tick: 0, timeMs: 0, channels: { ...channels, ...extra } })
      send({ tick: 1, timeMs: tickMs, channels: { ...channels, ...extra } })
      display(delay)
      display(delay + tickMs / 2)
      return calls
    }
    expect(drawnFor({})).toEqual(drawnFor({ "face.gazeX": 0, "face.gazeY": 0 }))
  })

  test("draws nothing before its first frame is due, then draws it", () => {
    const { send, display, drawn, pending } = setup()
    expect(pending()).toBe(0)
    send({ tick: 0, timeMs: 0, channels: { "face.eyeOpenness": 0.4 } })
    display(delay - 1)
    expect(drawn()).toEqual([])
    display(delay)
    const [values, ...rest] = drawn()
    expect(rest).toEqual([])
    expect(values!["face.breath"]).toBeCloseTo(0, 9)
    expect(values!["face.eyeOpenness"]).toBeCloseTo(0.4, 9)
    expect(values!["face.mouthCurve"]).toBeCloseTo(0, 9)
    expect(values!["face.mouthOpenness"]).toBeCloseTo(0, 9)
  })

  test("interpolates between two consecutive frames on frame time", () => {
    const { send, display, drawn } = setup()
    send({ tick: 0, timeMs: 0, channels: { "face.eyeOpenness": 1 } })
    send({ tick: 1, timeMs: tickMs, channels: { "face.eyeOpenness": 0 } })
    send({ tick: 2, timeMs: 2 * tickMs, channels: { "face.eyeOpenness": 0 } })
    for (const t of [0, 0.25, 0.5, 1]) display(delay + t * tickMs)
    const eyes = drawn().map((values) => values["face.eyeOpenness"])
    expect(eyes[0]).toBeCloseTo(1, 9)
    expect(eyes[1]).toBeCloseTo(0.75, 9)
    expect(eyes[2]).toBeCloseTo(0.5, 9)
    expect(eyes[3]).toBeCloseTo(0, 9)
  })

  test("ignores channels it doesn't support and draws missing ones at rest", () => {
    const face = { "face.breath": 0.7, "face.mouthOpenness": 0.2 }
    const plain = setup()
    plain.send({ tick: 0, timeMs: 0, channels: face })
    plain.display(delay)
    const crowded = setup()
    crowded.send({
      tick: 0,
      timeMs: 0,
      channels: { ...face, "body.tail": 0.9, "affect.pleasantness": -1 },
    })
    crowded.display(delay)
    expect(crowded.drawn()).toEqual(plain.drawn())
    expect(plain.drawn()[0]!["face.eyeOpenness"]).toBe(1)
  })

  test("presents each frame's time at that time plus its offset plus the presentation delay, never earlier, while frames arrive unevenly", () => {
    const { send, display, drawn, drawnAt } = setup()
    const offset = 7
    const lateness = (tick: number) => offset + ((tick * 37) % 31)
    let arrived = 0
    let tick = 0
    for (let refresh = 1; refresh <= 600; refresh++) {
      const at = refresh * 16.3 + (refresh % 4) * 1.1
      for (;;) {
        const arrival = Math.max(arrived, tick * tickMs + lateness(tick))
        if (arrival > at) break
        send(ramp(tick++), (arrived = arrival))
      }
      display(at)
    }
    expect(drawnAt().length).toBeGreaterThan(590)
    expect(drawnAt()[0]).toBeGreaterThanOrEqual(offset + delay)
    drawn().forEach((values, i) => {
      expect(timeOf(values)).toBeCloseTo(drawnAt()[i]! - offset - delay, 4)
    })
  })

  test("lowers its offset when a frame arrives sooner after its time than the first did", () => {
    const { send, display, drawn } = setup()
    send(ramp(0), 30)
    display(30 + delay)
    for (let tick = 1; tick <= 12; tick++) {
      send(ramp(tick), tick * tickMs + 20 + (tick % 3) * 5)
    }
    display(260)
    const [first, second] = drawn().map(timeOf)
    expect(first).toBeCloseTo(0, 6)
    expect(second).toBeCloseTo(260 - 20 - delay, 4)
  })

  test("holds the newest frame once the playhead has passed it, never drawing past it", () => {
    const { send, display, drawn } = setup()
    const newest = 10 * tickMs
    for (let tick = 0; tick <= 10; tick++) send(ramp(tick))
    const times: number[] = []
    for (let at = newest; at <= 500; at += tickMs) {
      display(at)
      times.push(at)
    }
    const passed = drawn().filter((_, i) => times[i]! - delay >= newest)
    expect(passed.length).toBeGreaterThan(10)
    for (const values of passed) expect(timeOf(values)).toBeCloseTo(newest, 6)
  })

  test.each([30, 60, 144])(
    "moves at the display's pace at %i Hz, never holding or rushing",
    (displayHz) => {
      const { send, display, drawn, drawnAt } = setup()
      let at = 0
      let tick = 0
      for (let refresh = 0; refresh < 600; refresh++) {
        at += 1000 / displayHz + ((refresh % 5) - 2) * 0.05
        while (tick * tickMs <= at) send(ramp(tick++), at)
        display(at)
      }
      const times = drawnAt()
      const drawnTimes = drawn().map(timeOf)
      for (let i = 101; i < drawnTimes.length; i++) {
        expect(drawnTimes[i]! - drawnTimes[i - 1]!).toBeCloseTo(
          times[i]! - times[i - 1]!,
          4
        )
      }
    }
  )

  test("follows a display that slows to a third of its rate within a frame", () => {
    const { send, display, drawn } = setup()
    let tick = 0
    let at = 0
    for (let i = 0; i < 60; i++) {
      send(ramp(tick++), at)
      display(at)
      at += tickMs
    }
    for (let i = 0; i < 60; i++) {
      for (let k = 0; k < 3; k++) send(ramp(tick++), at)
      display(at)
      at += 3 * tickMs
    }
    const strides = drawn()
      .slice(-60)
      .map(timeOf)
      .map((time, i, times) => time - (times[i - 1] ?? time))
    for (const stride of strides.slice(1)) {
      expect(stride).toBeCloseTo(3 * tickMs, 4)
    }
  })

  test.each([400, 1900])(
    "after a %i ms stall, draws the present at once and never the blink that fell inside it",
    (stallMs) => {
      const { send, display, drawn, drawnAt } = setup()
      const from = 1000
      const end = from + stallMs
      const blink = { from: from + 100, to: from + 250 }
      const frame = (tick: number): Frame => {
        const shut = tick * tickMs >= blink.from && tick * tickMs <= blink.to
        const { channels, ...time } = ramp(tick)
        return {
          ...time,
          channels: { ...channels, "face.eyeOpenness": shut ? 0 : 1 },
        }
      }
      let tick = 0
      for (let at = 0; at <= end + 1000; at += tickMs) {
        if (at > from && at < end) continue
        while (tick * tickMs <= at) send(frame(tick++), at)
        display(at)
      }
      const times = drawnAt()
      const after = drawn().filter((_, i) => times[i]! >= end)
      expect(timeOf(after[0]!)).toBeCloseTo(
        times.find((at) => at >= end)! - delay,
        4
      )
      after.forEach((values, i) => {
        const at = times[times.length - after.length + i]!
        expect(timeOf(values)).toBeCloseTo(at - delay, 4)
        expect(values["face.eyeOpenness"]).toBe(1)
      })
    }
  )

  test.each([60, 10])(
    "across a skipped gap at %i Hz, holds the last frame, then cuts to the wake frame at its time",
    (ticksPerSecond) => {
      const { send, display, drawn } = setup()
      const step = 1000 / ticksPerSecond
      const skippedTicks = 5 * ticksPerSecond
      const livedOf = (tick: number) => (tick < 20 ? tick : tick + skippedTicks)
      const timeMsOf = (tick: number) => (livedOf(tick) * 1000) / ticksPerSecond
      const last = timeMsOf(19)
      const wake = timeMsOf(20)
      const expected: number[] = []
      let newest = 0
      let tick = 0
      for (let at = 0; at <= wake + 1000; at += tickMs) {
        if (at > last + step && at < wake) continue
        for (; timeMsOf(tick) <= at; tick++) {
          newest = timeMsOf(tick)
          send(ramp(tick, newest), at)
        }
        display(at)
        const playhead = at - delay
        if (playhead < 0) continue
        const held =
          tick < 3 && playhead < timeMsOf(1)
            ? 0
            : playhead > last && playhead < wake
              ? last
              : undefined
        expected.push(held ?? Math.min(playhead, newest))
      }
      const drawnTimes = drawn().map(timeOf)
      expect(drawnTimes).toHaveLength(expected.length)
      drawnTimes.forEach((time, i) => {
        expect(time).toBeCloseTo(expected[i]!, 4)
      })
      const held = drawnTimes.filter((time) => Math.abs(time - last) < 1e-6)
      expect(held.length).toBeGreaterThanOrEqual(Math.floor(delay / tickMs))
    }
  )

  test("holds the first frame when the first two frames span a skipped gap", () => {
    const { send, display, drawn } = setup()
    const wake = 5000
    send(ramp(0, 0), 0)
    display(60)
    send(ramp(1, wake), wake)
    display(wake)
    send(ramp(2, wake + tickMs), wake + tickMs)
    display(wake + tickMs)
    display(wake + delay)
    const times = drawn().map(timeOf)
    expect(times).toHaveLength(4)
    for (const held of times.slice(0, 3)) expect(held).toBe(0)
    expect(times[3]).toBeCloseTo(wake, 6)
  })

  test("stops drawing when stopped", () => {
    const { renderer, send, display, drawn } = setup()
    send(ramp(0))
    display(delay)
    renderer.stop()
    send(ramp(1))
    display(delay + tickMs)
    display(delay + 2 * tickMs)
    expect(drawn()).toHaveLength(1)
  })

  test("a draw that throws stops the drawing and is thrown from the next render", () => {
    const { send, context, display, started } = setup()
    send(ramp(0))
    display(delay)
    const broken = new Error("lost context")
    context.ellipse = () => {
      throw broken
    }
    send(ramp(1))
    display(delay + tickMs)
    display(delay + 2 * tickMs)
    expect(started()).toBe(2)
    expect(() => send(ramp(2))).toThrow(broken)
  })
})
