import { describe, expect, expectTypeOf, test } from "vitest"
import {
  createAudioContextOutput,
  type AudioContextLike,
  type Note,
} from "../src/index.ts"
import { fakeAudioContext } from "./fake-audio-context.ts"

const note = (startS: number, lengthS = 0.2): Note => ({
  startS,
  lengthS,
  pitchHz: 330,
  endPitchHz: 278,
  filterHz: 1200,
  peak: 0.3,
})

/** Times from `from` to `to`, every 0.1 ms. */
const times = (from: number, to: number) =>
  Array.from(
    { length: Math.round((to - from) * 10_000) + 1 },
    (_, i) => from + i / 10_000
  )

/** Lets every promise that can settle now settle. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

function setup(options?: Parameters<typeof fakeAudioContext>[0]) {
  const fake = fakeAudioContext(options)
  return { ...fake, output: createAudioContextOutput(fake.context) }
}

describe("the AudioContext output", () => {
  test("takes a browser AudioContext", () => {
    expectTypeOf<AudioContext>().toExtend<AudioContextLike>()
  })

  test("passes the context's clock, latencies and timestamp through, live", () => {
    const { output, context, advanceTo } = setup()
    advanceTo(2.5)
    context.outputLatency = 0.04
    expect(output.currentTime).toBe(2.5)
    expect(output.baseLatency).toBe(0.005)
    expect(output.outputLatency).toBe(0.04)
    expect(output.getOutputTimestamp?.()).toEqual(context.getOutputTimestamp())
  })

  test.each([
    ["running", "running"],
    ["suspended", "suspended"],
    ["closed", "closed"],
    ["interrupted", "suspended"],
  ] as const)("reads the context's %s state as %s", (state, read) => {
    const { output, setState } = setup()
    setState(state)
    expect(output.state).toBe(read)
  })

  test("plays a note as a sawtooth through a resonant lowpass filter and a gain to the destination, gliding from its pitch to its end pitch", () => {
    const { output, context, oscillators, filters, gains } = setup()
    output.schedule(note(1))
    const [oscillator] = oscillators
    const [filter] = filters
    const [gain] = gains
    expect(oscillator!.type).toBe("sawtooth")
    expect(oscillator!.connected).toEqual([filter])
    expect(filter!.connected).toEqual([gain])
    expect(gain!.connected).toEqual([context.destination])
    expect(filter!.type).toBe("lowpass")
    expect(filter!.frequency.value).toBe(1200)
    expect(filter!.Q.value).toBeGreaterThan(1)
    expect(oscillator!.frequency.valueAt(1)).toBe(330)
    expect(oscillator!.frequency.valueAt(1.2)).toBeCloseTo(278, 9)
    expect(oscillator!.startTime).toBe(1)
    expect(oscillator!.stopTime).toBeCloseTo(1.2, 9)
  })

  test.each([0.2, 0.02])(
    "shapes a note of %f s with an envelope that starts and ends at 0 and reaches its peak",
    (lengthS) => {
      const { output, gains, heard } = setup()
      output.schedule(note(1, lengthS))
      const gain = gains[0]!.gain
      expect(gain.valueAt(1)).toBe(0)
      expect(gain.valueAt(1 + lengthS)).toBeCloseTo(0, 9)
      const levels = times(1, 1 + lengthS).map((time) => heard(0, time))
      expect(Math.max(...levels)).toBeCloseTo(0.3, 9)
      expect(Math.min(...levels)).toBeGreaterThanOrEqual(0)
    }
  )

  test("stops a note before its start, so its oscillator never sounds", () => {
    const { output, oscillators, advanceTo, heard } = setup()
    advanceTo(0.5)
    output.schedule(note(1)).stop()
    const oscillator = oscillators[0]!
    expect(oscillator.stopTime).toBeLessThanOrEqual(oscillator.startTime!)
    for (const time of times(0.5, 1.5)) expect(heard(0, time)).toBe(0)
  })

  describe.each([
    ["without cancelAndHoldAtTime, as on Firefox", false],
    ["with cancelAndHoldAtTime, as on Chrome", true],
  ])("%s", (_, withHold) => {
    test.each([
      ["in its attack", 0.2, 1.004],
      ["at its peak", 0.2, 1.1],
      ["in its release", 0.2, 1.19],
      ["shorter than its attack and release, after its peak", 0.02, 1.015],
    ])(
      "fades a note %s from where its gain is, with no jump, to 0 over 15 ms or by its own end if that comes first, and never holds",
      (_, lengthS, at) => {
        const { output, advanceTo, gains, oscillators, heard, holds } = setup({
          withHold,
        })
        const sound = output.schedule(note(1, lengthS))
        advanceTo(at)
        const gain = gains[0]!.gain
        const before = gain.valueAt(at)
        expect(before).toBeGreaterThan(0)
        sound.fade(0.015)
        expect(Math.abs(gain.valueAt(at) - before)).toBeLessThan(1e-9)
        expect(Math.abs(gain.valueAt(at + 1e-6) - before)).toBeLessThan(1e-4)
        const end = Math.min(at + 0.015, 1 + lengthS)
        const fading = times(at, end).map((time) => heard(0, time))
        fading.slice(1).forEach((level, i) => {
          expect(level).toBeLessThanOrEqual(fading[i]!)
        })
        expect(gain.valueAt(end)).toBeCloseTo(0, 9)
        expect(oscillators[0]!.stopTime).toBeCloseTo(end, 9)
        expect(holds()).toBe(0)
      }
    )
  })

  test("suspends the context only once every sounding note has faded over 15 ms, and stops the notes not yet started", async () => {
    const { output, advanceTo, log, heard, oscillators, suspendedAt } = setup()
    output.schedule(note(1))
    output.schedule(note(1.02))
    output.schedule(note(1.5))
    advanceTo(1.05)
    const suspended = output.suspend()
    await settled()
    expect(log).toEqual([])
    expect(oscillators[2]!.stopTime).toBeLessThanOrEqual(1.5)
    advanceTo(1.06)
    await settled()
    expect(log).toEqual([])
    advanceTo(1.065)
    await suspended
    expect(log).toEqual(["suspend"])
    expect(suspendedAt()).toBeGreaterThanOrEqual(1.065)
    for (const i of [0, 1]) {
      expect(heard(i, 1.05)).toBeGreaterThan(0)
      expect(heard(i, 1.06)).toBeGreaterThan(0)
      expect(heard(i, 1.065)).toBe(0)
    }
    await output.resume()
    expect(log).toEqual(["suspend", "resume"])
    for (const time of times(1.065, 2)) {
      for (const i of [0, 1, 2]) expect(heard(i, time)).toBe(0)
    }
  })

  test("suspends a context that isn't running at once, since its notes can't end", async () => {
    const { output, advanceTo, setState, log } = setup()
    output.schedule(note(1))
    advanceTo(1.05)
    setState("interrupted")
    const settled = await Promise.race([
      output.suspend().then(() => "suspended"),
      new Promise((resolve) => setTimeout(() => resolve("waiting"), 0)),
    ])
    expect(settled).toBe("suspended")
    expect(log).toEqual(["suspend"])
  })
})
