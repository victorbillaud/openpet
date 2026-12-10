import type { Frame, SyllableEvent, TimedEvent } from "@openpet/contract"
import {
  createWebAudioRenderer,
  noteOf,
  voiceDefaults,
} from "@openpet/renderer-web-audio"
import { describe, expect, test } from "vitest"
import { createSound } from "../../demos/web/sound.ts"
import { fakeAudioContext } from "../../packages/renderer-web-audio/test/fake-audio-context.ts"

const tickMs = 1000 / 60
/** Past the fake context's timestamp pair, so the renderer reads its latencies. */
const startMs = 2000
const neutral = { pleasantness: 0, energy: 0 }

/** A syllable told apart by its pitch step, a horizon after `tick`. */
const syllable = (tick: number, pitchStep: number): SyllableEvent => ({
  kind: "syllable",
  id: `syllable ${pitchStep}`,
  timeMs: (tick + 12) * tickMs,
  payload: { lengthMs: 300, role: "passing", pitchStep },
})

const pitchOf = (pitchStep: number) =>
  noteOf(syllable(0, pitchStep).payload, neutral, voiceDefaults).pitchHz

/** The page: one sound, and the audio renderer of each run on its output. */
function page() {
  const contexts: ReturnType<typeof fakeAudioContext>[] = []
  const sound = createSound(() => {
    const fake = fakeAudioContext()
    contexts.push(fake)
    return fake.context
  })
  let host = startMs
  /** Starts a run: a new audio renderer whose frames start at tick 0. */
  function run() {
    const renderer = createWebAudioRenderer({
      output: sound.output,
      now: () => host,
    })
    const runStartMs = host
    return (tick: number, events: readonly TimedEvent[] = []) => {
      host = runStartMs + tick * tickMs
      const frame: Frame = { tick, timeMs: tick * tickMs, channels: {} }
      renderer.render(frame, events)
    }
  }
  /** The pitch of each note scheduled on the context, in order. */
  const pitches = () =>
    (contexts[0]?.oscillators ?? []).map((oscillator) =>
      oscillator.frequency.valueAt(oscillator.startTime!)
    )
  return { sound, contexts, run, pitches }
}

describe("the web demo's sound", () => {
  test("creates no context before the first toggle, and schedules no note while off", async () => {
    const { sound, contexts, run, pitches } = page()
    const send = run()
    for (let tick = 0; tick < 60; tick++) {
      send(tick, tick % 10 === 0 ? [syllable(tick, tick / 10)] : [])
    }
    expect(contexts).toHaveLength(0)
    await sound.turn(true)
    await sound.turn(false)
    for (let tick = 60; tick < 120; tick++) {
      send(tick, tick % 10 === 0 ? [syllable(tick, tick / 10)] : [])
    }
    expect(contexts).toHaveLength(1)
    expect(pitches()).toEqual([])
  })

  test("after the unlock, sounds no syllable from before it", async () => {
    const { sound, run, pitches } = page()
    const send = run()
    send(0, [syllable(0, -2)])
    await sound.turn(true)
    for (let tick = 1; tick < 30; tick++) send(tick)
    send(30, [syllable(30, 2)])
    expect(pitches()).toEqual([pitchOf(2)])
  })

  test("turning off fades the sounding note, then suspends, and turning on resumes", async () => {
    const { sound, contexts, run } = page()
    const send = run()
    await sound.turn(true)
    send(0, [syllable(0, 1)])
    const fake = contexts[0]!
    const start = fake.oscillators[0]!.startTime!
    const at = start + 0.1
    fake.advanceTo(at)
    const peak = fake.heard(0, at)
    expect(peak).toBeGreaterThan(0)

    const off = sound.turn(false)
    const fadeEnd = at + 0.02 + 0.015
    fake.advanceTo(fadeEnd)
    await off
    expect(fake.log).toEqual(["resume", "suspend"])
    expect(fake.heard(0, fadeEnd - 0.0075)).toBeCloseTo(peak / 2)
    expect(fake.heard(0, fadeEnd)).toBe(0)
    expect(fake.suspendedAt()).toBeGreaterThanOrEqual(fadeEnd)

    await sound.turn(true)
    expect(fake.log).toEqual(["resume", "suspend", "resume"])
    expect(fake.context.state).toBe("running")
    expect(contexts).toHaveLength(1)
  })

  test("keeps sound on across a restarted run, since the toggle belongs to the page", async () => {
    const { sound, contexts, run, pitches } = page()
    await sound.turn(true)
    run()(0, [syllable(0, 1)])
    const restarted = run()
    for (let tick = 0; tick < 30; tick++) restarted(tick)
    restarted(30, [syllable(30, 3)])
    expect(pitches()).toEqual([pitchOf(1), pitchOf(3)])
    expect(contexts).toHaveLength(1)
    expect(contexts[0]!.log).toEqual(["resume"])
  })
})
