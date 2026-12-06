import type { Frame } from "@openpet/contract"
import { describe, expect, test } from "vitest"
import { createCanvasRenderer } from "../src/index.ts"
import { drawings, fakeContext, valuesOf } from "./fake-context.ts"

const tickMs = 1000 / 60

function setup() {
  let time = 0
  let pending: (() => void)[] = []
  const { context, calls } = fakeContext()
  const renderer = createCanvasRenderer({
    context,
    tickHz: 60,
    now: () => time,
    requestFrame: (draw) => pending.push(draw),
  })
  function display(ms = tickMs) {
    time += ms
    const due = pending
    pending = []
    for (const draw of due) draw()
  }
  const started = () => drawings(calls).length
  const drawn = () => drawings(calls).map(valuesOf)
  return {
    renderer,
    context,
    calls,
    display,
    started,
    drawn,
    pending: () => pending.length,
  }
}

/** Breath that rises with the tick, so the drawn breath tells the position. */
const ramp = (tick: number): Frame => ({
  tick,
  timeMs: tick * tickMs,
  channels: { "face.breath": tick / 1000 },
})
const positionOf = (values: { "face.breath": number }) =>
  Math.round(values["face.breath"] * 1000 * 1e6) / 1e6

describe("the canvas renderer", () => {
  test("declares the face channels it draws, gaze included", () => {
    expect(setup().renderer.capabilities).toEqual({
      channels: [
        "face.breath",
        "face.eyeOpenness",
        "face.mouthCurve",
        "face.mouthOpenness",
        "face.gazeX",
        "face.gazeY",
      ],
    })
  })

  test("draws a frame without gaze exactly as one looking straight ahead", () => {
    const channels = { "face.breath": 0.4, "face.eyeOpenness": 0.7 }
    const drawnFor = (extra: Record<string, number>) => {
      const { renderer, display, calls } = setup()
      renderer.render({
        tick: 0,
        timeMs: 0,
        channels: { ...channels, ...extra },
      })
      renderer.render({
        tick: 1,
        timeMs: tickMs,
        channels: { ...channels, ...extra },
      })
      display()
      display()
      return calls
    }
    expect(drawnFor({})).toEqual(drawnFor({ "face.gazeX": 0, "face.gazeY": 0 }))
  })

  test("draws nothing before its first frame, then draws it", () => {
    const { renderer, display, drawn, pending } = setup()
    expect(pending()).toBe(0)
    renderer.render({
      tick: 0,
      timeMs: 0,
      channels: { "face.eyeOpenness": 0.4 },
    })
    display()
    const [values, ...rest] = drawn()
    expect(rest).toEqual([])
    expect(values!["face.breath"]).toBeCloseTo(0, 9)
    expect(values!["face.eyeOpenness"]).toBeCloseTo(0.4, 9)
    expect(values!["face.mouthCurve"]).toBeCloseTo(0, 9)
    expect(values!["face.mouthOpenness"]).toBeCloseTo(0, 9)
  })

  test("interpolates between two consecutive frames on its own clock", () => {
    const { renderer, display, drawn } = setup()
    renderer.render({ tick: 0, timeMs: 0, channels: { "face.eyeOpenness": 1 } })
    renderer.render({
      tick: 1,
      timeMs: tickMs,
      channels: { "face.eyeOpenness": 0 },
    })
    display()
    display(tickMs / 4)
    display(tickMs / 4)
    display(tickMs / 2)
    const eyes = drawn().map((values) => values["face.eyeOpenness"])
    expect(eyes[0]).toBeCloseTo(1, 9)
    expect(eyes[1]).toBeCloseTo(0.75, 9)
    expect(eyes[2]).toBeCloseTo(0.5, 9)
    expect(eyes[3]).toBeCloseTo(0, 9)
  })

  test("ignores channels it doesn't support and draws missing ones at rest", () => {
    const face = { "face.breath": 0.7, "face.mouthOpenness": 0.2 }
    const plain = setup()
    plain.renderer.render({ tick: 0, timeMs: 0, channels: face })
    plain.display()
    const crowded = setup()
    crowded.renderer.render({
      tick: 0,
      timeMs: 0,
      channels: { ...face, "body.tail": 0.9, "affect.pleasantness": -1 },
    })
    crowded.display()
    expect(crowded.drawn()).toEqual(plain.drawn())
    expect(plain.drawn()[0]!["face.eyeOpenness"]).toBe(1)
  })

  test("trails the newest frame by at most two ticks while frames arrive unevenly", () => {
    const { renderer, display, drawn } = setup()
    const newest: number[] = []
    let tick = 0
    for (let i = 0; i < 300; i++) {
      const arriving = i % 3 === 1 ? 0 : i % 3 === 2 ? 2 : 1
      for (let k = 0; k < arriving; k++) renderer.render(ramp(tick++))
      display()
      newest.push(tick - 1)
    }
    drawn().forEach((values, i) => {
      const lag = newest[i]! - positionOf(values)
      expect(lag).toBeGreaterThanOrEqual(0)
      expect(lag).toBeLessThanOrEqual(2)
    })
  })

  test.each([30, 60, 144])(
    "moves at the display's pace at %i Hz, never holding or rushing",
    (displayHz) => {
      const { renderer, display, drawn } = setup()
      const strides: number[] = []
      let time = 0
      let tick = 0
      for (let refresh = 0; refresh < 600; refresh++) {
        const ms = 1000 / displayHz + ((refresh % 5) - 2) * 0.05
        time += ms
        while (tick * tickMs <= time) renderer.render(ramp(tick++))
        display(ms)
        strides.push(ms / tickMs)
      }
      const positions = drawn().map(positionOf)
      positions.slice(10).forEach((position, i) => {
        expect(position - positions[i + 9]!).toBeCloseTo(strides[i + 10]!, 5)
      })
    }
  )

  test("after a stall, plays every missed frame at twice the speed, then keeps up", () => {
    const { renderer, display, drawn } = setup()
    let tick = 0
    for (let i = 0; i < 60; i++) {
      renderer.render(ramp(tick++))
      display()
    }
    const before = drawn().length
    for (let i = 0; i < 30; i++) renderer.render(ramp(tick++))
    display(30 * tickMs)
    for (let i = 0; i < 40; i++) {
      renderer.render(ramp(tick++))
      display()
    }
    const positions = drawn()
      .slice(before - 1)
      .map(positionOf)
    const strides = positions.slice(1).map((p, i) => p - positions[i]!)
    expect(Math.max(...strides)).toBeLessThanOrEqual(2 + 1e-9)
    expect(strides.slice(0, 25).every((s) => Math.abs(s - 2) < 1e-9)).toBe(true)
    const caughtUp = positions.findIndex((p, i) => p >= 88 + i - 1)
    expect(caughtUp).toBeGreaterThan(25)
    expect(caughtUp).toBeLessThanOrEqual(32)
    expect(positions.at(-1)).toBe(tick - 2)
  })

  test("follows a display that slows to a third of its rate within a few frames", () => {
    const { renderer, display, drawn } = setup()
    let tick = 0
    for (let i = 0; i < 60; i++) {
      renderer.render(ramp(tick++))
      display()
    }
    for (let i = 0; i < 60; i++) {
      for (let k = 0; k < 3; k++) renderer.render(ramp(tick++))
      display(3 * tickMs)
    }
    const positions = drawn().slice(-40).map(positionOf)
    positions.slice(1).forEach((position, i) => {
      expect(position - positions[i]!).toBeCloseTo(3, 9)
    })
  })

  test("never trails by more than two seconds", () => {
    const { renderer, display, drawn } = setup()
    renderer.render(ramp(0))
    display()
    for (let tick = 1; tick <= 200; tick++) renderer.render(ramp(tick))
    display()
    expect(200 - positionOf(drawn().at(-1)!)).toBeLessThanOrEqual(120)
  })

  test("stops drawing when stopped", () => {
    const { renderer, display, drawn } = setup()
    renderer.render(ramp(0))
    display()
    renderer.stop()
    renderer.render(ramp(1))
    display()
    display()
    expect(drawn()).toHaveLength(1)
  })

  test("a draw that throws stops the drawing and is thrown from the next render", () => {
    const { renderer, context, display, started } = setup()
    renderer.render(ramp(0))
    display()
    const broken = new Error("lost context")
    context.ellipse = () => {
      throw broken
    }
    renderer.render(ramp(1))
    display()
    display()
    expect(started()).toBe(2)
    expect(() => renderer.render(ramp(2))).toThrow(broken)
  })
})
