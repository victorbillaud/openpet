import type { Frame, SyllableEvent } from "@openpet/contract"
import { breathing } from "@openpet/behaviors"
import { createRuntime, planningHorizonMs } from "@openpet/core"
import { createPlayhead } from "@openpet/renderer-canvas"
import { createWebAudioRenderer } from "@openpet/renderer-web-audio"
import { beforeAll, describe, expect, test } from "vitest"
import {
  fakeOutput,
  type Reports,
} from "../../packages/renderer-web-audio/test/fake-output.ts"

const tickHz = 60
const stall = { from: 10_000, ms: 500 }
const lateDropMs = 125

/** Every sixth tick publishes a syllable a horizon after its frame, as babble does. */
const eventsOf = (frame: Frame): SyllableEvent[] =>
  frame.tick % 6 === 0
    ? [
        {
          kind: "syllable",
          id: `syllable ${frame.tick}`,
          timeMs: frame.timeMs + planningHorizonMs,
          payload: { lengthMs: 100, role: "passing", pitchStep: frame.tick },
        },
      ]
    : []

/**
 * Runs a creature for 20 s on a display that refreshes at `displayHz`, with
 * one stall, through a canvas playhead and the audio renderer on one host
 * clock. The playhead draws a breath that rises with frame time, so its draws
 * tell when it presents each engine time.
 */
function play(displayHz: number, reports: Reports, latencyMs: number) {
  const fake = fakeOutput({ reports, latencyMs })
  let pending: (() => void)[] = []
  const draws: { readonly time: number; readonly position: number }[] = []
  const ruler = createPlayhead({
    draw: (values) =>
      draws.push({ time: fake.now(), position: values["face.breath"] * 1e6 }),
    now: fake.now,
    requestFrame: (draw) => pending.push(draw),
  })
  const audio = createWebAudioRenderer({ output: fake.output, now: fake.now })
  const published: { readonly event: SyllableEvent; readonly at: number }[] = []
  const runtime = createRuntime({
    creature: { behaviors: [breathing()] },
    seed: 1,
    tickHz,
    renderers: [
      {
        render: (frame) =>
          ruler.render(
            { ...frame, channels: { "face.breath": frame.timeMs / 1e6 } },
            []
          ),
      },
      {
        render: (frame) => {
          const events = eventsOf(frame)
          for (const event of events) published.push({ event, at: fake.now() })
          audio.render(frame, events)
        },
      },
    ],
    onRendererError: (error) => {
      throw error
    },
  })
  const refreshMs = 1000 / displayHz
  for (let refresh = 0; refresh * refreshMs <= 20_000; refresh++) {
    const time = 100 + refresh * refreshMs
    if (time > stall.from && time < stall.from + stall.ms) continue
    fake.at(time)
    runtime.advance(time)
    const due = pending
    pending = []
    for (const draw of due) draw()
  }
  /** When the playhead passes engine time `timeMs`, on the host clock. */
  const presentedAt = (timeMs: number) => {
    const draw = draws.find(({ position }) => position >= timeMs)
    return draw && draw.time - (draw.position - timeMs)
  }
  const heard = fake.scheduled.flatMap(({ syllable, heardAt, scheduledAt }) => {
    const { event } = published.find(
      ({ event }) => event.payload.pitchStep === syllable.pitchStep
    )!
    const presented = presentedAt(event.timeMs)
    return presented === undefined ? [] : [{ heardAt, scheduledAt, presented }]
  })
  return { scheduled: fake.scheduled, published, presentedAt, heard }
}

describe.each<[number, Reports, number]>([
  [60, "pair and latency", 0],
  [60, "pair and latency", 200],
  [144, "pair", 120],
  [144, "latency", 120],
  [60, "neither", 80],
  [144, "pair and latency", 600],
])(
  "syllables at %i Hz, with %s reported and %i ms of latency",
  (displayHz, reports, latencyMs) => {
    let run: ReturnType<typeof play>
    beforeAll(() => {
      run = play(displayHz, reports, latencyMs)
    })

    test("are never heard before the canvas presents their time", () => {
      expect(run.heard.length).toBeGreaterThan(150)
      for (const { heardAt, presented } of run.heard) {
        expect(heardAt).toBeGreaterThanOrEqual(presented - 1e-6)
      }
    })

    test("are heard when the canvas presents their time, late only by a latency nothing reports or one past the lead", () => {
      const unreported = reports === "neither" ? latencyMs : 0
      for (const { heardAt, presented, scheduledAt } of run.heard) {
        expect(heardAt).toBeCloseTo(
          Math.max(presented + unreported, scheduledAt + latencyMs),
          6
        )
      }
    })

    test("after a stall, are dropped exactly when more than 125 ms past their time on the host clock, and the rest play in the order they arrive", () => {
      const stale = run.published.filter(
        ({ event, at }) => at - run.presentedAt(event.timeMs)! > lateDropMs
      )
      expect(stale.length).toBeGreaterThan(0)
      expect(run.scheduled.map(({ syllable }) => syllable.pitchStep)).toEqual(
        run.published
          .filter((published) => !stale.includes(published))
          .map(({ event }) => event.payload.pitchStep)
      )
    })
  }
)
