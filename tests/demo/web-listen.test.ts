import type { Frame, SyllableEvent } from "@openpet/contract"
import { noteOf, voiceDefaults } from "@openpet/renderer-web-audio"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { scenarios } from "../../demos/web/listen/scenarios.ts"
import {
  createTunedVoice,
  pinPresets,
  pinSliders,
  voicePresets,
  voiceSliders,
} from "../../demos/web/listen/tuning.ts"
import { fakeOutput } from "../../packages/renderer-web-audio/test/fake-output.ts"
import { inputsOf, shownAt } from "../replay/inputs.ts"
import { replay } from "../replay/replay.ts"

const seed = 7
const tickMs = 1000 / 60
const started = new Map([
  ["tool.succeeded", "tool.started"],
  ["tool.failed", "tool.started"],
  ["turn.ended", "turn.started"],
])

const meanOf = (name: string, channel: string) => {
  const { frames } = replay(creature, scenarios[name]!, seed)
  return (
    frames.reduce((sum, frame) => sum + frame.channels[channel]!, 0) /
    frames.length
  )
}

describe("the listening page's scenarios", () => {
  test("are calm, working, a failure streak and a recovery", () => {
    expect(Object.keys(scenarios)).toEqual([
      "calm",
      "working",
      "failure streak",
      "recovery",
    ])
  })

  test.each(Object.keys(scenarios))(
    "%s is a valid fixture of 20 to 40 s whose texts make babble speak at seed 7",
    (name) => {
      const fixture = scenarios[name]!
      expect(fixture.seconds).toBeGreaterThanOrEqual(20)
      expect(fixture.seconds).toBeLessThanOrEqual(40)
      expect(fixture.events[0]).toEqual([0, "session.start"])
      const opened = new Set<string>()
      let last = 0
      for (const [atMs, type, id] of fixture.events) {
        expect(atMs).toBeGreaterThanOrEqual(last)
        last = atMs
        expect([
          "session.start",
          ...Object.keys(creature.appraisal ?? {}),
        ]).toContain(type)
        const opener = started.get(type)
        if (opener) expect(opened).toContain(`${opener} ${id}`)
        else opened.add(`${type} ${id}`)
      }
      expect(last).toBeLessThan(fixture.seconds * 1000)
      expect(fixture.text ?? []).not.toEqual([])
      const { texts, dropped } = inputsOf(creature, fixture)
      expect(dropped).toEqual([])
      const ends = texts.map(({ atMs, text }) => shownAt(atMs, text.length))
      expect(Math.max(...ends)).toBeLessThan(fixture.seconds * 1000)

      const syllables = replay(creature, fixture, seed).events.filter(
        ({ event }) => event.kind === "syllable"
      )
      expect(syllables.length).toBeGreaterThan(0)
    }
  )

  test("move the affect the way their names say", () => {
    const calm = {
      pleasantness: meanOf("calm", "affect.pleasantness"),
      energy: meanOf("calm", "affect.energy"),
    }
    expect(meanOf("failure streak", "affect.pleasantness")).toBeLessThan(
      calm.pleasantness
    )
    expect(meanOf("working", "affect.energy")).toBeGreaterThan(calm.energy)
    expect(meanOf("recovery", "affect.pleasantness")).toBeGreaterThan(
      meanOf("failure streak", "affect.pleasantness")
    )
  })
})

/** A syllable told apart by its pitch step, a horizon after `tick`. */
const syllable = (tick: number, pitchStep: number): SyllableEvent => ({
  kind: "syllable",
  id: `syllable ${tick}`,
  timeMs: (tick + 12) * tickMs,
  payload: { lengthMs: 150, role: "ending", pitchStep },
})

const own = { "affect.pleasantness": 0.4, "affect.energy": -0.3 }

function listen(pins = {}) {
  const fake = fakeOutput()
  const voice = createTunedVoice({
    output: fake.output,
    voice: voiceDefaults,
    pins,
    now: fake.now,
  })
  const frames: Frame[] = []
  function send(tick: number, events: readonly SyllableEvent[] = []) {
    fake.at(tick * tickMs)
    const frame: Frame = { tick, timeMs: tick * tickMs, channels: { ...own } }
    frames.push(frame)
    voice.render(frame, events)
  }
  return { ...fake, voice, frames, send }
}

describe("the listening page's voice", () => {
  test("pins the affect only in the frames it hands the audio renderer, and following gives the frame's own back", () => {
    const { voice, send, scheduled, frames } = listen()
    send(0, [syllable(0, 1)])
    voice.pin({ "affect.energy": 0.8 })
    send(1, [syllable(1, 2)])
    voice.pin({ "affect.pleasantness": -0.9, "affect.energy": 0.8 })
    send(2, [syllable(2, 3)])
    voice.pin({})
    send(3, [syllable(3, 4)])

    const noteAt = (tick: number, pleasantness: number, energy: number) => ({
      startS: scheduled[tick]!.note.startS,
      ...noteOf(
        syllable(tick, tick + 1).payload,
        { pleasantness, energy },
        voiceDefaults
      ),
    })
    expect(scheduled.map(({ note }) => note)).toEqual([
      noteAt(0, 0.4, -0.3),
      noteAt(1, 0.4, 0.8),
      noteAt(2, -0.9, 0.8),
      noteAt(3, 0.4, -0.3),
    ])
    for (const frame of frames) expect(frame.channels).toEqual(own)
  })

  test("a voice change recreates the audio renderer, and the next syllable's note is in the new voice", () => {
    const { voice, send, scheduled } = listen({ "affect.energy": 0 })
    send(0, [syllable(0, 1)])
    const tuned = { ...voiceDefaults, basePitchHz: 220, formantHz: 3000 }
    voice.tune(tuned)
    for (let tick = 1; tick < 6; tick++) send(tick)
    send(6, [syllable(6, 2)])

    const affect = { pleasantness: 0.4, energy: 0 }
    expect(scheduled.map(({ note }) => note)).toEqual([
      {
        startS: scheduled[0]!.note.startS,
        ...noteOf(syllable(0, 1).payload, affect, voiceDefaults),
      },
      {
        startS: scheduled[1]!.note.startS,
        ...noteOf(syllable(6, 2).payload, affect, tuned),
      },
    ])
    expect(scheduled[1]!.heardAt).toBeCloseTo(syllable(6, 2).timeMs + 50, 6)
  })
})

describe("the listening page's presets", () => {
  const within = (value: number, { min, max }: { min: number; max: number }) =>
    value >= min && value <= max

  test("start with the voice's defaults and with following the creature", () => {
    expect(voicePresets[0]!.voice).toEqual(voiceDefaults)
    expect(pinPresets[0]!.pins).toEqual({})
  })

  test.each(voicePresets.map((preset) => [preset.name, preset] as const))(
    "%s sets every voice option within its slider's range, and says what it sounds like",
    (_, { voice, hint }) => {
      expect(Object.keys(voice).sort()).toEqual(
        Object.keys(voiceSliders).sort()
      )
      for (const [option, range] of Object.entries(voiceSliders)) {
        expect(within(voice[option as keyof typeof voice], range)).toBe(true)
      }
      expect(hint).not.toBe("")
    }
  )

  test.each(pinPresets.map((preset) => [preset.name, preset] as const))(
    "%s pins each affect channel within its slider's range, and says what it sounds like",
    (_, { pins, hint }) => {
      for (const [channel, value] of Object.entries(pins)) {
        const range = pinSliders[channel as keyof typeof pinSliders]
        expect(range).toBeDefined()
        expect(within(value, range)).toBe(true)
      }
      expect(hint).not.toBe("")
    }
  )

  test("have names of their own", () => {
    for (const presets of [voicePresets, pinPresets]) {
      const names = presets.map(({ name }) => name)
      expect(new Set(names).size).toBe(names.length)
    }
  })

  test("leave no slider unexplained", () => {
    for (const range of [
      ...Object.values(voiceSliders),
      ...Object.values(pinSliders),
    ]) {
      expect(range.hint).not.toBe("")
    }
  })
})
