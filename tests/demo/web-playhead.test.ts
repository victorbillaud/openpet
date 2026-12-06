import { faceProfile, type Frame } from "@openpet/contract"
import { createCanvasRenderer } from "@openpet/renderer-canvas"
import { describe, expect, test } from "vitest"
import {
  drawings,
  fakeContext,
  valuesOf,
} from "../../packages/renderer-canvas/test/fake-context.ts"
import { createPlayhead } from "../../demos/web/playhead.ts"

const tickHz = 60
const tickMs = 1000 / tickHz
const channels = Object.keys(faceProfile.channels)

/** Every channel moves differently from tick to tick, inside its range. */
const varied = (tick: number): Frame => ({
  tick,
  channels: {
    "face.breath": (tick % 40) / 20,
    "face.eyeOpenness": ((tick * 7) % 11) / 10,
    "face.mouthCurve": ((tick * 3) % 9) / 4 - 1,
    "face.mouthOpenness": ((tick * 5) % 13) / 12,
  },
})

/** Leaves out a different set of channels on most ticks. */
const sparse = (tick: number): Frame => ({
  tick,
  channels: Object.fromEntries(
    Object.entries(varied(tick).channels).filter(
      (_, i) => (tick + i) % (i + 2) !== 0
    )
  ),
})

/** The canvas renderer and the copied playhead on one fake clock and one display. */
function pair() {
  let time = 0
  let pending: (() => void)[] = []
  let broken: Error | undefined
  const clock = {
    tickHz,
    now: () => time,
    requestFrame: (draw: () => void) => pending.push(draw),
  }
  const face = fakeContext()
  const canvas = createCanvasRenderer({ context: face.context, ...clock })
  const drawn: Record<string, number>[] = []
  const playhead = createPlayhead({
    channels: faceProfile.channels,
    ...clock,
    draw(values) {
      if (broken) throw broken
      drawn.push({ ...values })
    },
  })
  return {
    canvas,
    playhead,
    render(frame: Frame) {
      canvas.render(frame)
      playhead.render(frame)
    },
    display(ms = tickMs) {
      time += ms
      const due = pending
      pending = []
      for (const draw of due) draw()
    },
    stop() {
      canvas.stop()
      playhead.stop()
    },
    breakDrawing(error: Error) {
      broken = error
      face.context.ellipse = () => {
        throw error
      }
    },
    startedByCanvas: () => drawings(face.calls).length,
    drawnByCanvas: () => drawings(face.calls).map(valuesOf),
    drawnByPlayhead: () => drawn,
  }
}

type Pair = ReturnType<typeof pair>

const jitter = (i: number) => tickMs + ((i % 5) - 2) * 0.05

const scenarios: Record<string, (p: Pair) => void> = {
  "steady playback with uneven frame arrival"(p) {
    let tick = 0
    for (let i = 0; i < 300; i++) {
      const arriving = i % 3 === 1 ? 0 : i % 3 === 2 ? 2 : 1
      for (let k = 0; k < arriving; k++) p.render(varied(tick++))
      p.display(jitter(i))
    }
  },
  "a stall followed by the catch-up"(p) {
    let tick = 0
    for (let i = 0; i < 60; i++) {
      p.render(varied(tick++))
      p.display()
    }
    for (let i = 0; i < 30; i++) p.render(varied(tick++))
    p.display(30 * tickMs)
    for (let i = 0; i < 40; i++) {
      p.render(varied(tick++))
      p.display(jitter(i))
    }
  },
  "a display at a third of the rate"(p) {
    let tick = 0
    for (let i = 0; i < 60; i++) {
      p.render(varied(tick++))
      p.display()
    }
    for (let i = 0; i < 60; i++) {
      for (let k = 0; k < 3; k++) p.render(varied(tick++))
      p.display(3 * tickMs)
    }
  },
  "a gap longer than two seconds"(p) {
    p.render(varied(0))
    p.display()
    for (let tick = 1; tick <= 150; tick++) p.render(varied(tick))
    p.display(2500)
    for (let tick = 151; tick < 190; tick++) {
      p.render(varied(tick))
      p.display()
    }
  },
  "frames with missing channels"(p) {
    for (let tick = 0; tick < 200; tick++) {
      p.render(sparse(tick))
      p.display(jitter(tick))
    }
  },
  stop(p) {
    let tick = 0
    for (; tick < 20; tick++) {
      p.render(varied(tick))
      p.display()
    }
    p.stop()
    for (; tick < 40; tick++) {
      p.render(varied(tick))
      p.display()
    }
  },
}

describe("the web demo's playhead, against the canvas renderer's", () => {
  test("declares the same capabilities", () => {
    const { canvas, playhead } = pair()
    expect(playhead.capabilities).toEqual(canvas.capabilities)
  })

  test.each(Object.entries(scenarios))(
    "gives the same values on every display frame: %s",
    (_, scenario) => {
      const p = pair()
      scenario(p)
      const expected = p.drawnByCanvas()
      const actual = p.drawnByPlayhead()
      expect(expected.length).toBeGreaterThan(10)
      expect(actual).toHaveLength(expected.length)
      expected.forEach((values, i) => {
        for (const channel of channels) {
          expect(actual[i]![channel], `frame ${i}, ${channel}`).toBeCloseTo(
            values[channel as keyof typeof values],
            9
          )
        }
      })
    }
  )

  test("a draw that throws stops both, and both throw it from the next render", () => {
    const p = pair()
    for (let tick = 0; tick < 10; tick++) {
      p.render(varied(tick))
      p.display()
    }
    const broken = new Error("lost device")
    p.breakDrawing(broken)
    p.render(varied(10))
    p.display()
    p.display()
    expect(p.drawnByPlayhead()).toHaveLength(10)
    expect(p.startedByCanvas()).toBe(11)
    expect(() => p.canvas.render(varied(11))).toThrow(broken)
    expect(() => p.playhead.render(varied(11))).toThrow(broken)
  })
})
