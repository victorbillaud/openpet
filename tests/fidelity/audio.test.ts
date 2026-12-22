import {
  faceProfile,
  presentationDelayMs,
  type Frame,
  type SyllableEvent,
  type TimedEvent,
} from "@openpet/contract"
import { breathing } from "@openpet/behaviors"
import { createRuntime, defaultTickHz, planningHorizonMs } from "@openpet/core"
import { createPlayhead } from "@openpet/playhead"
import {
  createWebAudioRenderer,
  noteOf,
  voiceDefaults,
} from "@openpet/renderer-web-audio"
import { beforeAll, describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import {
  fakeOutput,
  type Reports,
  type Scheduled,
} from "../../packages/renderer-web-audio/test/fake-output.ts"
import { defaultChunk } from "../replay/inputs.ts"
import {
  fixtureNames,
  loadFixture,
  perFixture,
  replay,
} from "../replay/replay.ts"

const tickHz = 60
const stall = { from: 10_000, ms: 560 }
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
 * one stall, through a playhead and the audio renderer on one host
 * clock. The playhead draws a breath that rises with frame time, so its draws
 * tell when it presents each engine time.
 */
function play(displayHz: number, reports: Reports, latencyMs: number) {
  const fake = fakeOutput({ reports, latencyMs })
  let pending: (() => void)[] = []
  const draws: { readonly time: number; readonly position: number }[] = []
  const ruler = createPlayhead({
    channels: faceProfile.channels,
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
        contract: 1,
        render: (frame) =>
          ruler.render(
            { ...frame, channels: { "face.breath": frame.timeMs / 1e6 } },
            []
          ),
      },
      {
        contract: 1,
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
  const heard = fake.scheduled.flatMap(({ step, heardAt, scheduledAt }) => {
    const { event } = published.find(
      ({ event }) => event.payload.pitchStep === step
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
      expect(
        run.published.some(({ event, at }) => {
          const late = at - run.presentedAt(event.timeMs)!
          return late > lateDropMs - 25 && late <= lateDropMs
        })
      ).toBe(true)
      expect(run.scheduled.map(({ step }) => step)).toEqual(
        run.published
          .filter((published) => !stale.includes(published))
          .map(({ event }) => event.payload.pitchStep)
      )
    })
  }
)

/**
 * Replays a fixture with the demo creature at seed 7 through the audio
 * renderer on the fake output, on the replay's host clock. Keeps each event
 * with the host time and the audio time it arrived at and the affect of its
 * frame, and when the canvas
 * playhead presents an engine time, by its rule: the time plus the smallest
 * lead of a frame's arrival over its time, plus the presentation delay.
 */
const heard = perFixture((name) => {
  const fake = fakeOutput()
  let offset = Infinity
  const audio = createWebAudioRenderer({ output: fake.output, now: fake.now })
  const arrived: {
    readonly event: TimedEvent
    readonly at: number
    readonly audioAt: number
    readonly affect: { readonly pleasantness: number; readonly energy: number }
  }[] = []
  const thrown: unknown[] = []
  replay(demo, loadFixture(name), 7, defaultTickHz, defaultChunk, {
    renderers: [
      {
        contract: 1,
        render(frame, events) {
          offset = Math.min(offset, fake.now() - frame.timeMs)
          const affect = {
            pleasantness: frame.channels["affect.pleasantness"]!,
            energy: frame.channels["affect.energy"]!,
          }
          for (const event of events) {
            arrived.push({
              event,
              at: fake.now(),
              audioAt: fake.currentTime(),
              affect,
            })
          }
          try {
            audio.render(frame, events)
          } catch (error) {
            thrown.push(error)
          }
        },
      },
    ],
    at(now, advance) {
      fake.at(now)
      advance()
    },
  })
  const presentedAt = (timeMs: number) => timeMs + offset + presentationDelayMs
  const syllables = arrived.flatMap(({ event, at, affect }) =>
    event.kind === "syllable" ? [{ event, at, affect }] : []
  )
  const freshArrivals = syllables.filter(
    ({ event, at }) => at - presentedAt(event.timeMs) <= lateDropMs
  )
  const fresh = freshArrivals.map(({ event }) => event)
  const soundOf = new Map<string, Scheduled>(
    fresh.map((event, i) => [event.id, fake.scheduled[i]!])
  )
  const cancels = arrived.flatMap(({ event, audioAt }) => {
    if (event.kind !== "cancel") return []
    const target = syllables.find(
      (syllable) => syllable.event.id === event.payload.target
    )!.event
    const sound = soundOf.get(target.id)
    const when =
      sound === undefined
        ? "unscheduled"
        : audioAt < sound.start
          ? "before its start"
          : audioAt < sound.start + target.payload.lengthMs / 1000
            ? "sounding"
            : "over"
    return [{ cancel: event, target, sound, when }]
  })
  return { fake, presentedAt, freshArrivals, fresh, soundOf, cancels, thrown }
})

describe.each(fixtureNames().filter((name) => loadFixture(name).text))(
  "the audio renderer on what the demo creature publishes replaying %s",
  (name) => {
    test("schedules every syllable that isn't stale exactly once, in the order they are published, as the note of its frame's affect", () => {
      const { fake, freshArrivals } = heard(name)
      expect(freshArrivals.length).toBeGreaterThan(0)
      expect(fake.scheduled.map(({ note }) => note)).toEqual(
        freshArrivals.map(({ event, affect }, i) => ({
          startS: fake.scheduled[i]?.note.startS,
          ...noteOf(event.payload, affect, voiceDefaults),
        }))
      )
    })

    test("never plays a syllable before the canvas presents its time", () => {
      const { fresh, soundOf, presentedAt } = heard(name)
      for (const { id, timeMs } of fresh) {
        const { heardAt, stoppedAt } = soundOf.get(id)!
        if (stoppedAt !== undefined) continue
        expect(heardAt, id).toBeGreaterThanOrEqual(presentedAt(timeMs) - 1e-6)
      }
    })

    test("stops a syllable cancelled before its start, so it is never heard", () => {
      for (const { cancel, sound, when } of heard(name).cancels) {
        if (when !== "before its start") continue
        expect(sound!.stoppedAt, cancel.id).toBeDefined()
        expect(sound!.fadedAt, cancel.id).toBeUndefined()
      }
    })

    test("does nothing for a cancel of a syllable already over", () => {
      for (const { cancel, sound, when } of heard(name).cancels) {
        if (when !== "over") continue
        expect(sound!.stoppedAt, cancel.id).toBeUndefined()
        expect(sound!.fadedAt, cancel.id).toBeUndefined()
      }
    })

    test("never throws", () => {
      expect(heard(name).thrown).toEqual([])
    })
  }
)

test("text-cut-by-restart's session.start stops a syllable timed after it before it is heard", () => {
  const cut = heard("text-cut-by-restart").cancels.filter(
    ({ cancel, target }) => target.timeMs > cancel.timeMs
  )
  expect(cut.length).toBeGreaterThan(0)
  for (const { when } of cut) expect(when).toBe("before its start")
})

test("text-across-hidden-tab's wake cancels a syllable that played out during the gap", () => {
  const { cancels } = heard("text-across-hidden-tab")
  expect(cancels.some(({ when }) => when === "over")).toBe(true)
})
