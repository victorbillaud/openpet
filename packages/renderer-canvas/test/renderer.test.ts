import {
  presentationDelayMs,
  type Frame,
  type TimedEvent,
} from "@openpet/contract"
import { describe, expect, test } from "vitest"
import { createCanvasRenderer } from "../src/index.ts"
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
  /** Hands the renderer a frame and its events, which arrive at the frame's time on its clock. */
  function send(frame: Frame, events: readonly TimedEvent[] = []) {
    time = frame.timeMs
    renderer.render(frame, events)
  }
  /** Runs the draws the renderer asked for, at `at` on its clock. */
  function display(at: number) {
    time = at
    const due = pending
    pending = []
    for (const draw of due) draw()
  }
  const drawn = () => drawings(calls).map(valuesOf)
  return { renderer, calls, send, display, drawn }
}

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

  test("draws the same with and without a clip playing", () => {
    const drawnWith = (events: readonly TimedEvent[]) => {
      const { send, display, calls } = setup()
      const channels = { "face.breath": 0.4, "face.mouthCurve": -0.5 }
      send({ tick: 0, timeMs: 0, channels }, events)
      for (const t of [0, 0.5, 2]) display(delay + t * tickMs)
      return calls
    }
    const wince: TimedEvent = {
      kind: "clip",
      id: "player:0",
      timeMs: 0,
      payload: { name: "wince", size: 1, lengthMs: 800 },
    }
    const calls = drawnWith([wince])
    expect(calls).toEqual(drawnWith([]))
    expect(drawings(calls)).toHaveLength(3)
  })
})
