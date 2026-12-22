import {
  presentationDelayMs,
  type CancelEvent,
  type Frame,
  type SyllableEvent,
  type TimedEvent,
} from "@openpet/contract"
import { describe, expect, test } from "vitest"
import {
  createWebAudioRenderer,
  noteOf,
  voiceDefaults,
  type Voice,
} from "../src/index.ts"
import { fakeOutput, type Reports } from "./fake-output.ts"

const tickMs = 1000 / 60
/** Stands in for the planning horizon, which the engine doesn't publish yet. */
const horizonMs = 200

const frameAt = (tick: number, channels: Frame["channels"] = {}): Frame => ({
  tick,
  timeMs: tick * tickMs,
  channels,
})

/** A syllable told apart by its pitch step, which the fake logs. */
const syllable = (n: number, timeMs: number): SyllableEvent => ({
  kind: "syllable",
  id: `syllable ${n}`,
  timeMs,
  payload: { lengthMs: 100, role: "passing", pitchStep: n },
})

const cancel = (n: number): CancelEvent => ({
  kind: "cancel",
  id: `cancel ${n}`,
  timeMs: 0,
  payload: { target: `syllable ${n}` },
})

function setup(
  options: Parameters<typeof fakeOutput>[0] & {
    readonly voice?: Partial<Voice>
  } = {}
) {
  const fake = fakeOutput(options)
  const renderer = createWebAudioRenderer({
    output: fake.output,
    now: fake.now,
    ...(options.voice && { voice: options.voice }),
  })
  /**
   * Hands the renderer the frame of `tick`, with `channels`, and its events,
   * arriving at `at` on the host clock.
   */
  function send(
    tick: number,
    events: readonly TimedEvent[] = [],
    at = tick * tickMs,
    channels: Frame["channels"] = {}
  ) {
    fake.at(at)
    renderer.render(frameAt(tick, channels), events)
  }
  return { ...fake, renderer, send }
}

describe("the web audio renderer", () => {
  test("declares the affect channels it voices, and syllables", () => {
    expect(setup().renderer.capabilities).toEqual({
      channels: ["affect.pleasantness", "affect.energy"],
      events: ["syllable"],
    })
  })

  test("plays each syllable as the note of the affect in the frame it arrived with, whatever later frames carry before it plays", () => {
    const { send, scheduled } = setup({ latencyMs: 100 })
    const affects = [
      { pleasantness: 0.5, energy: -0.3 },
      { pleasantness: -0.8, energy: 0.9 },
      { pleasantness: 0.1, energy: 0.4 },
    ]
    const events = [syllable(1, 200), syllable(2, 300), syllable(3, 400)]
    affects.forEach(({ pleasantness, energy }, tick) => {
      send(tick, [events[tick]!], tick * tickMs, {
        "affect.pleasantness": pleasantness,
        "affect.energy": energy,
      })
    })
    send(3, [], 3 * tickMs, { "affect.pleasantness": -1, "affect.energy": -1 })
    expect(scheduled.map(({ note }) => note)).toEqual(
      events.map(({ payload }, i) => ({
        startS: scheduled[i]!.note.startS,
        ...noteOf(payload, affects[i]!, voiceDefaults),
      }))
    )
  })

  test("voices a frame without affect channels at neutral affect, with its voice over the defaults", () => {
    const voice = { basePitchHz: 220, volume: 0.5 }
    const { send, scheduled } = setup({ voice })
    send(0, [syllable(0, horizonMs)])
    expect(scheduled[0]!.note).toEqual({
      startS: scheduled[0]!.note.startS,
      ...noteOf(
        syllable(0, 0).payload,
        { pleasantness: 0, energy: 0 },
        { ...voiceDefaults, ...voice }
      ),
    })
    expect(scheduled[0]!.note.pitchHz).toBe(220)
  })

  test.each([
    [0, 0],
    [0, 5],
    [200, 5],
    [200, 22],
  ])(
    "with %i ms of reported latency and a timestamp pair %i ms old, hears each syllable at its time plus the offset plus the presentation delay while frames arrive unevenly",
    (latencyMs, pairLagMs) => {
      const { send, scheduled } = setup({ latencyMs, pairLagMs })
      const lateness = (tick: number) =>
        tick === 0 ? 40 : 7 + ((tick * 37) % 31)
      let offset = Infinity
      const expected: number[] = []
      for (let tick = 0; tick < 120; tick += 3) {
        offset = Math.min(offset, lateness(tick))
        const timeMs = tick * tickMs + horizonMs
        send(tick, [syllable(tick, timeMs)], tick * tickMs + lateness(tick))
        expected.push(timeMs + offset + presentationDelayMs)
      }
      expect(scheduled).toHaveLength(expected.length)
      scheduled.forEach(({ heardAt }, i) => {
        expect(heardAt).toBeCloseTo(expected[i]!, 6)
      })
    }
  )

  test.each<[Reports, number]>([
    ["pair and latency", 0],
    ["pair", 0],
    ["latency", 0],
    ["empty pair and latency", 0],
    ["neither", 100],
  ])(
    "counts latency once: with %s reported, a syllable 100 ms deep in the output is heard %i ms late, never early",
    (reports, late) => {
      const { send, scheduled } = setup({ reports, latencyMs: 100 })
      send(0)
      send(6, [syllable(1, 6 * tickMs + horizonMs)])
      expect(scheduled[0]!.heardAt).toBeCloseTo(
        6 * tickMs + horizonMs + presentationDelayMs + late,
        6
      )
    }
  )

  test.each<[Reports, number]>([
    ["pair and latency", 0],
    ["latency", 0],
    ["neither", 110],
  ])(
    "counts the base latency with the output latency as one source: with %s reported, 10 ms of base and 100 ms of output latency play %i ms late",
    (reports, late) => {
      const { send, scheduled } = setup({
        reports,
        baseLatencyMs: 10,
        latencyMs: 100,
      })
      send(0)
      send(6, [syllable(1, 6 * tickMs + horizonMs)])
      expect(scheduled[0]!.heardAt).toBeCloseTo(
        6 * tickMs + horizonMs + presentationDelayMs + late,
        6
      )
    }
  )

  test.each(["suspended", "closed"] as const)(
    "drops a syllable that arrives while the output is %s, and never plays it once the output runs",
    (state) => {
      const { send, log, setState } = setup()
      setState(state)
      send(0, [syllable(1, horizonMs)])
      setState("running")
      send(1)
      send(2, [syllable(2, 2 * tickMs + horizonMs)])
      expect(log).toEqual(["schedule 2"])
    }
  )

  // With 100 ms of latency, syllable 1 starts at 150 on the host clock and
  // syllable 2 at 250.
  test("when the output stops running, stops every sound not yet started and forgets them all", () => {
    const { send, log, at, setState } = setup({ latencyMs: 100 })
    send(0, [syllable(1, 200), syllable(2, 300)])
    at(160)
    setState("suspended")
    send(6, [], 160)
    setState("running")
    send(7, [cancel(1), cancel(2)], 170)
    expect(log).toEqual(["schedule 1", "schedule 2", "stop 2"])
  })

  // The output's clock stops for the second it is suspended, so the pair from
  // before would put the syllables a second late.
  test("after the output runs again, skips a timestamp pair from before it stopped and falls back to the reported latency", () => {
    const { send, scheduled, at, setState } = setup({
      baseLatencyMs: 10,
      latencyMs: 100,
    })
    send(0, [], 100)
    at(1000)
    setState("suspended")
    send(54, [], 1000)
    at(2000)
    setState("running")
    const timed = [syllable(1, 2100), syllable(2, 2150)]
    send(114, timed, 2000)
    send(115, [syllable(3, 2200)], 115 * tickMs + 100)
    expect(scheduled.map(({ heardAt }) => heardAt)).toEqual(
      [2100, 2150, 2200].map((timeMs) =>
        expect.closeTo(timeMs + 100 + presentationDelayMs, 6)
      )
    )
  })

  // Nothing renders between the suspend and the resume, as in a hidden tab.
  test("skips a timestamp pair from before the output stopped even when no render saw it stop", () => {
    const { send, scheduled, at, setState } = setup({
      baseLatencyMs: 10,
      latencyMs: 100,
    })
    send(0, [], 100)
    at(1000)
    setState("suspended")
    at(2000)
    setState("running")
    send(114, [syllable(1, 2100)], 2000)
    expect(scheduled[0]!.heardAt).toBeCloseTo(
      2100 + 100 + presentationDelayMs,
      6
    )
  })

  // A pair that maps the present past the sample heard now plays the
  // syllable late by as much, and the fallback plays it on time.
  test.each([
    [2, 2],
    [19, 19],
    [21, 0],
    [1037, 0],
  ])(
    "uses a timestamp pair that maps the present %i ms past the audio clock only within 20 ms, so the syllable is heard %i ms late",
    (pairAheadMs, late) => {
      const { send, scheduled } = setup({ latencyMs: 0, pairAheadMs })
      send(0)
      send(6, [syllable(1, 6 * tickMs + horizonMs)])
      expect(scheduled[0]!.heardAt).toBeCloseTo(
        6 * tickMs + horizonMs + presentationDelayMs + late,
        6
      )
    }
  )

  // Before an output's first render, a browser's pair is 0 and 0. It maps
  // the present to the host time, within 20 ms of the audio clock when the
  // output started within 20 ms of the host clock's origin.
  test("skips a pair with no performance time from an output started 10 ms after the host clock's origin", () => {
    const { send, scheduled } = setup({
      reports: "empty pair and latency",
      latencyMs: 100,
      startMs: 10,
    })
    send(0)
    send(6, [syllable(1, 6 * tickMs + horizonMs)])
    expect(scheduled[0]!.heardAt).toBeCloseTo(
      6 * tickMs + horizonMs + presentationDelayMs,
      6
    )
  })

  test("plays a latency past the lead late, at once, never early", () => {
    const { send, scheduled, currentTime } = setup({ latencyMs: 400 })
    send(0, [syllable(1, horizonMs)])
    expect(scheduled[0]!.note.startS).toBe(currentTime())
    expect(scheduled[0]!.heardAt).toBeCloseTo(400, 6)
  })

  test("reads a fresh timestamp pair for every syllable", () => {
    const { send, timestampReads } = setup()
    send(0, [syllable(1, 200), syllable(2, 300)])
    send(1, [cancel(1), syllable(3, 400)])
    expect(timestampReads()).toBe(3)
  })

  test("drops a syllable more than 125 ms past its time on the host clock and starts one within it at once", () => {
    const { send, scheduled, log, currentTime } = setup()
    send(0)
    send(30, [syllable(1, 700), syllable(2, 824.9), syllable(3, 825)], 1000)
    expect(log).toEqual(["schedule 3"])
    expect(scheduled[0]!.note.startS).toBe(currentTime())
    expect(scheduled[0]!.heardAt).toBeCloseTo(1000, 6)
  })

  test.each<Reports>(["pair and latency", "pair", "latency"])(
    "drops nothing for a large constant latency alone, with %s reported",
    (reports) => {
      const { send, scheduled } = setup({ reports, latencyMs: 1000 })
      for (let tick = 1; tick <= 60; tick++) {
        send(tick, [syllable(tick, tick * tickMs + horizonMs)])
      }
      expect(scheduled).toHaveLength(60)
      for (const { heardAt, scheduledAt } of scheduled) {
        expect(heardAt).toBeCloseTo(scheduledAt + 1000, 6)
      }
    }
  )

  // With 100 ms of latency, the syllable timed 200 starts at 150 on the
  // host clock, is heard at 250 and is over at 250.
  test("stops a syllable cancelled before its start, so it never starts", () => {
    const { send, log } = setup({ latencyMs: 100 })
    send(0, [syllable(1, 200)])
    send(6, [cancel(1)], 140)
    expect(log).toEqual(["schedule 1", "stop 1"])
  })

  test("fades a syllable cancelled after its start over 0.015 s", () => {
    const { send, log } = setup({ latencyMs: 100 })
    send(0, [syllable(1, 200)])
    send(6, [cancel(1)], 160)
    expect(log).toEqual(["schedule 1", "fade 1 0.015"])
  })

  test("ignores a cancel of an unknown id, a dropped syllable, a sound that is over and one already cancelled", () => {
    const { send, log } = setup({ latencyMs: 100 })
    send(0, [syllable(1, 200), syllable(2, 300)])
    send(6, [cancel(2)], 100)
    send(30, [syllable(3, 500)], 1000)
    send(31, [cancel(1), cancel(2), cancel(3), cancel(99)], 1010)
    expect(log).toEqual(["schedule 1", "schedule 2", "stop 2"])
  })

  test("handles a catch-up's events in the order they arrive, a cancel before its tick's new syllable", () => {
    const { send, log } = setup()
    send(0)
    const at = (tick: number) => tick * tickMs + horizonMs
    send(1, [syllable(1, at(1))], 100)
    send(2, [cancel(1), syllable(2, at(2))], 100)
    send(3, [syllable(3, at(3)), cancel(3)], 100)
    expect(log).toEqual([
      "schedule 1",
      "stop 1",
      "schedule 2",
      "schedule 3",
      "stop 3",
    ])
  })

  test("ignores an event kind it doesn't present", () => {
    const { send, log } = setup()
    const blink = { kind: "blink", id: "blink", timeMs: 200, payload: {} }
    send(0, [blink as unknown as TimedEvent])
    expect(log).toEqual([])
  })

  test("lets an output's error out of render, so the runtime detaches it", () => {
    const { output, now } = fakeOutput()
    const renderer = createWebAudioRenderer({
      output: {
        ...output,
        schedule() {
          throw new Error("no audio device")
        },
      },
      now,
    })
    expect(() => renderer.render(frameAt(0), [syllable(1, 200)])).toThrow(
      "no audio device"
    )
  })
})
