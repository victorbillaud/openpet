import {
  affectChannels,
  agentChannels,
  attentionChannels,
  faceProfile,
  presentationDelayMs,
  reflexChannels,
  type ChannelMeta,
  type ClipEvent,
  type Frame,
  type TimedEvent,
} from "@openpet/contract"
import { describe, expect, test } from "vitest"
import { createPlayhead } from "../src/index.ts"

const tickMs = 1000 / 60
const delay = presentationDelayMs

/** Plays the channels on a clock the test moves, and records each draw. */
function playing<Id extends string>(
  channels: Readonly<Record<Id, ChannelMeta>>
) {
  let time = 0
  let pending: (() => void)[] = []
  let broken: Error | undefined
  const draws: Readonly<Record<Id, number>>[] = []
  const clips: unknown[] = []
  const renderer = createPlayhead({
    channels,
    draw(values, clip) {
      draws.push(values)
      clips.push(clip)
      if (broken) throw broken
    },
    now: () => time,
    requestFrame: (draw) => pending.push(draw),
  })
  /** Hands the renderer a frame and its events, which arrive at `at` on its clock. */
  function send(
    frame: Frame,
    at = frame.timeMs,
    events: readonly TimedEvent[] = []
  ) {
    time = at
    renderer.render(frame, events)
  }
  const drawnAt: number[] = []
  /** Runs the draws the renderer asked for, at `at` on its clock. */
  function display(at: number) {
    time = at
    const before = draws.length
    const due = pending
    pending = []
    for (const draw of due) draw()
    if (draws.length > before) drawnAt.push(at)
  }
  return {
    renderer,
    send,
    display,
    breakDraw: (error: Error) => (broken = error),
    started: () => draws.length,
    drawn: () => draws,
    /** The clip each draw was given. */
    clips: () => clips,
    /** The clock time of each draw, since nothing is drawn before it is due. */
    drawnAt: () => drawnAt,
    pending: () => pending.length,
  }
}

const setup = () => playing(faceProfile.channels)

/** Breath that rises with the frame's time, so the drawn breath tells the playhead's time. */
const ramp = (tick: number, timeMs = tick * tickMs): Frame => ({
  tick,
  timeMs,
  channels: { "face.breath": timeMs / 1e6 },
})
const timeOf = (values: { readonly "face.breath": number }) =>
  values["face.breath"] * 1e6

describe("the playhead", () => {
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

  test("takes one lost tick for a gap: holds the last frame, then cuts to the next at its time", () => {
    const { send, display, drawn } = setup()
    for (const tick of [0, 1, 2]) send(ramp(tick))
    send(ramp(3, 4 * tickMs))
    for (const t of [2.5, 3, 3.9, 4.1]) display(delay + t * tickMs)
    const times = drawn().map(timeOf)
    expect(times).toHaveLength(4)
    for (const held of times.slice(0, 3)) {
      expect(held).toBeCloseTo(2 * tickMs, 6)
    }
    expect(times[3]).toBeCloseTo(4 * tickMs, 6)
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

  test("asks for no draw once stopped, even before its first frame", () => {
    const { renderer, send, pending } = setup()
    renderer.stop()
    send(ramp(0))
    expect(pending()).toBe(0)
  })

  test("a draw that throws stops the drawing and is thrown from the next render", () => {
    const { send, breakDraw, display, started } = setup()
    send(ramp(0))
    display(delay)
    const broken = new Error("lost context")
    breakDraw(broken)
    send(ramp(1))
    display(delay + tickMs)
    display(delay + 2 * tickMs)
    expect(started()).toBe(2)
    expect(() => send(ramp(2))).toThrow(broken)
  })
})

describe("the clip at the playhead", () => {
  const clipAt = (
    timeMs: number,
    name: string,
    lengthMs: number,
    size = 1
  ): ClipEvent => ({
    kind: "clip",
    id: `player:${timeMs}`,
    timeMs,
    payload: { name, size, lengthMs },
  })

  /**
   * The clip drawn at each engine time of `at`. A frame comes every 10 ms, at
   * its own time, with the event of that time if there is one.
   */
  function shownAt(at: readonly number[], events: readonly TimedEvent[]) {
    const { send, display, clips } = setup()
    let tick = 0
    for (const time of at) {
      for (; tick * 10 <= time + delay; tick++) {
        const timeMs = tick * 10
        send(
          ramp(tick, timeMs),
          timeMs,
          events.filter((event) => event.timeMs === timeMs)
        )
      }
      display(time + delay)
    }
    return clips()
  }

  test("shows from its event's time to its end, its progress linear on frame time", () => {
    const syllable: TimedEvent = {
      kind: "syllable",
      id: "babble:0",
      timeMs: 10,
      payload: { lengthMs: 100, role: "passing", pitchStep: 0 },
    }
    const wince = clipAt(20, "wince", 40, 1.25)
    expect(shownAt([10, 19, 20, 35, 59, 60, 90], [syllable, wince])).toEqual([
      undefined,
      undefined,
      { name: "wince", size: 1.25, progress: 0 },
      { name: "wince", size: 1.25, progress: 0.375 },
      { name: "wince", size: 1.25, progress: 0.975 },
      undefined,
      undefined,
    ])
  })

  test("starts over when the same clip plays twice in a row", () => {
    const twice = [clipAt(20, "relief", 40), clipAt(60, "relief", 40)]
    expect(shownAt([50, 60, 70, 100], twice)).toEqual([
      { name: "relief", size: 1, progress: 0.75 },
      { name: "relief", size: 1, progress: 0 },
      { name: "relief", size: 1, progress: 0.25 },
      undefined,
    ])
  })

  test("is the newest of two that overlap, and the older one never comes back", () => {
    const overlapping = [clipAt(20, "relief", 100), clipAt(50, "wince", 20)]
    expect(shownAt([40, 60, 80], overlapping)).toEqual([
      { name: "relief", size: 1, progress: 0.2 },
      { name: "wince", size: 1, progress: 0.5 },
      undefined,
    ])
  })

  test.each([
    ["joins partway", 40, { name: "wince", size: 1, progress: 0.5 }],
    ["never shows if it is already over", 60, undefined],
  ])("that arrives late %s", (_, playhead, shown) => {
    const { send, display, clips } = setup()
    send(ramp(0, 0))
    send(ramp(1, 10))
    send(ramp(2, 20), playhead + delay, [clipAt(20, "wince", 40)])
    display(playhead + delay)
    expect(clips()).toEqual([shown])
  })

  test("ends on time across a skipped gap, while the last frame is held", () => {
    const { send, display, drawn, clips } = setup()
    const wake = 5000
    send(ramp(0, 0))
    send(ramp(1, 10))
    send(ramp(2, 20), 20, [clipAt(20, "relief", 100)])
    for (const time of [70, 120]) display(time + delay)
    send(ramp(3, wake))
    display(wake + delay)
    expect(clips()).toEqual([
      { name: "relief", size: 1, progress: 0.5 },
      undefined,
      undefined,
    ])
    const [held, stillHeld, woken] = drawn().map(timeOf)
    expect(held).toBeCloseTo(20, 9)
    expect(stillHeld).toBeCloseTo(20, 9)
    expect(woken).toBeCloseTo(wake, 6)
  })
})

describe("the channels a playhead is given", () => {
  const tail = {
    range: [-1, 1],
    blend: "add",
    interpolation: "linear",
  } as const satisfies ChannelMeta

  test("plays the ten shared lines for a body with no face", () => {
    const shared = {
      ...affectChannels,
      ...agentChannels,
      ...reflexChannels,
      ...attentionChannels,
    }
    const ids = Object.keys(shared) as (keyof typeof shared)[]
    expect(ids).toHaveLength(10)
    const { renderer, send, display, drawn } = playing(shared)
    expect(renderer.capabilities).toEqual({ channels: ids, events: [] })
    for (let tick = 0; tick <= 2; tick++) {
      const lines = ids.map((id, i) => [id, (tick * (i + 1)) / 20])
      send({
        tick,
        timeMs: tick * tickMs,
        channels: { "face.breath": 1, ...Object.fromEntries(lines) },
      })
    }
    display(delay + 1.25 * tickMs)
    const [values, ...rest] = drawn()
    expect(rest).toEqual([])
    expect(Object.keys(values!)).toEqual(ids)
    ids.forEach((id, i) => {
      expect(values![id]).toBeCloseTo((1.25 * (i + 1)) / 20, 9)
    })
  })

  test("plays a channel of the creature's own beside the shared ones", () => {
    const { send, display, drawn } = playing({
      ...reflexChannels,
      "body.tail": tail,
    })
    const wag = [0, 0.2, 0.8]
    wag.forEach((value, tick) => {
      send({
        tick,
        timeMs: tick * tickMs,
        channels: { "body.tail": value, "reflex.breath": -value },
      })
    })
    display(delay + 1.5 * tickMs)
    const [values] = drawn()
    expect(values!["body.tail"]).toBeCloseTo(0.5, 9)
    expect(values!["reflex.breath"]).toBeCloseTo(-0.5, 9)
    expect(values!["reflex.blink"]).toBe(0)
  })

  test("draws a channel the frame lacks at rest: the value of its range closest to 0 for `add`, the top of its range for `min`", () => {
    const { send, display, drawn } = playing({
      "body.tail": { range: [-1, 2], blend: "add", interpolation: "linear" },
      "body.scale": {
        range: [0.5, 1.5],
        blend: "add",
        interpolation: "linear",
      },
      "body.sink": { range: [-2, -1], blend: "add", interpolation: "linear" },
      "body.lid": { range: [-1, 3], blend: "min", interpolation: "linear" },
    })
    send({ tick: 0, timeMs: 0, channels: {} })
    display(delay)
    expect(drawn()).toEqual([
      { "body.tail": 0, "body.scale": 0.5, "body.sink": -1, "body.lid": 3 },
    ])
  })

  test("draws a face with no channel in its frame at rest, eyes open", () => {
    const { send, display, drawn } = setup()
    send({ tick: 0, timeMs: 0, channels: {} })
    display(delay)
    expect(drawn()).toEqual([
      {
        "face.breath": 0,
        "face.eyeOpenness": 1,
        "face.mouthCurve": 0,
        "face.mouthOpenness": 0,
        "face.gazeX": 0,
        "face.gazeY": 0,
      },
    ])
  })

  test("holds a channel the next frame lacks until that frame's time, then draws it at rest", () => {
    const { send, display, drawn } = playing({ "body.tail": tail })
    const raised = { "body.tail": 0.6 }
    send({ tick: 0, timeMs: 0, channels: raised })
    send({ tick: 1, timeMs: tickMs, channels: raised })
    send({ tick: 2, timeMs: 2 * tickMs, channels: {} })
    for (const t of [1.1, 1.5, 1.9, 2.1]) display(delay + t * tickMs)
    const positions = drawn().map((values) => values["body.tail"])
    expect(positions).toHaveLength(4)
    for (const held of positions.slice(0, 3)) expect(held).toBeCloseTo(0.6, 9)
    expect(positions[3]).toBe(0)
  })

  test("moves a channel from its rest to the next frame's value when only the next frame has it", () => {
    const { send, display, drawn } = setup()
    send({ tick: 0, timeMs: 0, channels: {} })
    send({ tick: 1, timeMs: tickMs, channels: {} })
    send({
      tick: 2,
      timeMs: 2 * tickMs,
      channels: { "face.mouthCurve": 0.8, "face.eyeOpenness": 0.2 },
    })
    for (const t of [0.5, 1.25, 1.5, 2.1]) display(delay + t * tickMs)
    const curves = drawn().map((values) => values["face.mouthCurve"])
    const eyes = drawn().map((values) => values["face.eyeOpenness"])
    expect(curves).toHaveLength(4)
    for (const [i, expected] of [0, 0.2, 0.4, 0.8].entries()) {
      expect(curves[i]).toBeCloseTo(expected, 9)
    }
    for (const [i, expected] of [1, 0.8, 0.6, 0.2].entries()) {
      expect(eyes[i]).toBeCloseTo(expected, 9)
    }
  })

  test("types the values by the ids of the record, never by what `draw` reads", () => {
    const tailOnly = (values: { readonly "body.tail": number }) =>
      void values["body.tail"]
    const { capabilities } = createPlayhead({
      channels: { "body.tail": tail, "body.ear": tail },
      draw: tailOnly,
    })
    expect(capabilities?.channels).toEqual(["body.tail", "body.ear"])
    createPlayhead({
      channels: { "body.ear": tail },
      // @ts-expect-error `draw` needs a channel the record lacks.
      draw: tailOnly,
    })
    createPlayhead({
      channels: { "body.ear": tail },
      // @ts-expect-error `draw` reads a channel the record lacks.
      draw: (values) => void values["body.tail"],
    })
  })
})
