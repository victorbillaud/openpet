import { describe, expect, expectTypeOf, test } from "vitest"
import {
  createAudioContextOutput,
  type AudioContextLike,
  type Note,
  type ScheduledSound,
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

/** The largest change between two neighbouring levels. */
const steepest = (levels: readonly number[]) =>
  Math.max(...levels.slice(1).map((level, i) => Math.abs(level - levels[i]!)))

/** Lets every promise that can settle now settle. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

/** Whether `promise` settles once every promise that can settle now has. */
const settledWithin = (promise: Promise<unknown>) =>
  Promise.race([promise.then(() => true), settled().then(() => false)])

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

  test("plays a note as a sawtooth through a resonant lowpass filter, its envelope's gain and its fader's gain to the destination, gliding from its pitch to its end pitch", () => {
    const { output, context, oscillators, filters, gains } = setup()
    output.schedule(note(1))
    const [oscillator] = oscillators
    const [filter] = filters
    const [envelope, fader] = gains
    expect(oscillator!.type).toBe("sawtooth")
    expect(oscillator!.connected).toEqual([filter])
    expect(filter!.connected).toEqual([envelope])
    expect(envelope!.connected).toEqual([fader])
    expect(fader!.connected).toEqual([context.destination])
    expect(filter!.type).toBe("lowpass")
    expect(filter!.frequency.value).toBe(1200)
    expect(filter!.Q.value).toBeGreaterThan(1)
    expect(oscillator!.frequency.valueAt(1)).toBe(330)
    expect(oscillator!.frequency.valueAt(1.2)).toBeCloseTo(278, 9)
    expect(oscillator!.startTime).toBe(1)
    expect(oscillator!.stopTime).toBeCloseTo(1.2, 9)
  })

  test.each([0.2, 0.02])(
    "shapes a note of %f s with an envelope that starts and ends at 0 and reaches its peak by its attack, a quarter of a short note",
    (lengthS) => {
      const { output, gains, heard } = setup()
      output.schedule(note(1, lengthS))
      const gain = gains[0]!.gain
      expect(gain.valueAt(1)).toBe(0)
      expect(gain.valueAt(1 + lengthS)).toBeCloseTo(0, 9)
      const levels = times(1, 1 + lengthS).map((time) => heard(0, time))
      expect(Math.max(...levels)).toBeCloseTo(0.3, 9)
      expect(heard(0, 1 + Math.min(0.01, lengthS / 4))).toBeCloseTo(0.3, 9)
      expect(Math.min(...levels)).toBeGreaterThanOrEqual(0)
    }
  )

  // Chrome 158 started the oscillator a sample before the envelope's first
  // event in about 1 of 60 notes, and played that sample at the gain's
  // default of 1.
  test("holds a note's envelope at 0 before its start, so an oscillator that starts a sample early stays silent", () => {
    const { output, gains } = setup()
    output.schedule(note(1))
    expect(gains[0]!.gain.valueAt(1 - 1 / 48_000)).toBe(0)
  })

  test("stops a note before its start, so its oscillator never sounds", () => {
    const { output, oscillators, advanceTo, heard } = setup()
    advanceTo(0.5)
    output.schedule(note(1)).stop()
    const oscillator = oscillators[0]!
    expect(oscillator.stopTime).toBeLessThanOrEqual(oscillator.startTime!)
    for (const time of times(0.5, 1.5)) expect(heard(0, time)).toBe(0)
  })

  /** The steepest step of a lone full note's envelope, its attack. */
  const attackStep = () => {
    const { output, heard } = setup()
    output.schedule(note(1))
    return steepest(times(1, 1.2).map((time) => heard(0, time)))
  }

  test.each([
    ["a stop", (sound: ScheduledSound) => sound.stop()],
    [
      "a mute",
      (_: ScheduledSound, output: ReturnType<typeof setup>["output"]) =>
        void output.suspend(),
    ],
  ])(
    "fades rather than cuts, on %s, a note that starts within what the audio thread may already have rendered",
    (_, end) => {
      const { output, advanceTo, heard } = setup({ renderAheadS: 0.006 })
      const sound = output.schedule(note(1.003))
      advanceTo(1)
      const rendered = 1.006
      const before = times(1, rendered).map((time) => heard(0, time))
      end(sound, output)
      const after = times(rendered, 1.1).map((time) => heard(0, time))
      expect(steepest([...before, ...after])).toBeLessThanOrEqual(
        attackStep() + 1e-9
      )
      expect(heard(0, 1.1)).toBe(0)
    }
  )

  test("starts a note due before 20 ms past the clock at 20 ms past it, so the audio thread never renders its attack from the middle", () => {
    const { output, advanceTo, heard, oscillators } = setup({
      renderAheadS: 0.006,
    })
    advanceTo(1)
    output.schedule(note(1))
    expect(oscillators[0]!.startTime).toBeCloseTo(1.02, 9)
    const levels = times(1.006, 1.3).map((time) => heard(0, time))
    expect(steepest([0, ...levels])).toBeLessThanOrEqual(attackStep() + 1e-9)
  })

  describe.each([
    ["without cancelAndHoldAtTime, as on Firefox", false, 0],
    ["with cancelAndHoldAtTime, as on Chrome", true, 0],
    [
      "with the audio thread 6 ms past the clock it reports, as Chrome 158 can be",
      true,
      0.006,
    ],
  ])("%s", (_, withHold, renderAheadS) => {
    test.each([
      ["in its attack", 0.2, 1.004],
      ["at its peak", 0.2, 1.1],
      ["in its release", 0.2, 1.17],
      ["shorter than its attack and release, in its attack", 0.035, 1.002],
      ["shorter than its attack and release, after its peak", 0.035, 1.01],
    ])(
      "fades a note %s to 0 over 15 ms from 20 ms ahead of the clock, or by its own end if that comes first, never stepping faster than its envelope does, even between two automation calls",
      (_, lengthS, at) => {
        const own = setup()
        own.output.schedule(note(1, lengthS))
        const envelope = times(1, 1 + lengthS).map((time) => own.heard(0, time))
        const { output, advanceTo, oscillators, heard, renders } = setup({
          withHold,
          renderAheadS,
        })
        const sound = output.schedule(note(1, lengthS))
        advanceTo(at)
        const rendered = at + renderAheadS
        const before = times(1, rendered).map((time) => heard(0, time))
        const called = renders.length
        sound.fade(0.015)
        const between = renders.slice(called).map(([level]) => level!)
        const end = Math.min(at + 0.02 + 0.015, 1 + lengthS)
        const after = times(rendered, end + 0.001).map((time) => heard(0, time))
        expect(between.length).toBeGreaterThan(0)
        expect(steepest([...before, ...between, ...after])).toBeLessThanOrEqual(
          steepest(envelope) + 1e-9
        )
        expect(oscillators[0]!.stopTime).toBeCloseTo(end, 9)
      }
    )

    test("fades without cancelling or holding any automation, so the envelope keeps its shape", () => {
      const { output, advanceTo, cancels, holds } = setup({ withHold })
      const sound = output.schedule(note(1))
      advanceTo(1.004)
      sound.fade(0.015)
      expect(cancels()).toBe(0)
      expect(holds()).toBe(0)
    })
  })

  test("does nothing on a fade or a stop of a note already faded", () => {
    const levelsAfter = (again: (sound: ScheduledSound) => void) => {
      const { output, advanceTo, heard } = setup()
      const sound = output.schedule(note(1))
      advanceTo(1.1)
      sound.fade(0.015)
      advanceTo(1.105)
      again(sound)
      advanceTo(1.3)
      return times(1, 1.3).map((time) => heard(0, time))
    }
    const once = levelsAfter(() => {})
    expect(levelsAfter((sound) => sound.fade(0.015))).toEqual(once)
    expect(levelsAfter((sound) => sound.stop())).toEqual(once)
  })

  test("does nothing on a fade of a note already stopped, so it never sounds", () => {
    const { output, advanceTo, heard } = setup()
    const sound = output.schedule(note(1))
    advanceTo(0.5)
    sound.stop()
    advanceTo(1.05)
    sound.fade(0.015)
    advanceTo(1.3)
    for (const time of times(0.5, 1.3)) expect(heard(0, time)).toBe(0)
  })

  test("suspends the context only once every sounding note has faded, over 15 ms from 20 ms past the clock, and stops the notes not yet started", async () => {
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
    advanceTo(1.08)
    await settled()
    expect(log).toEqual([])
    advanceTo(1.085)
    await suspended
    expect(log).toEqual(["suspend"])
    expect(suspendedAt()).toBeGreaterThanOrEqual(1.085)
    for (const i of [0, 1]) {
      expect(heard(i, 1.05)).toBeGreaterThan(0)
      expect(heard(i, 1.06)).toBeGreaterThan(0)
      expect(heard(i, 1.085)).toBe(0)
    }
    await output.resume()
    expect(log).toEqual(["suspend", "resume"])
    for (const time of times(1.085, 2)) {
      for (const i of [0, 1, 2]) expect(heard(i, time)).toBe(0)
    }
  })

  test.each([
    ["while it fades its notes", 1.06],
    ["once it has suspended", 1.09],
  ])(
    "reads suspended from the moment suspend is called, and never plays a note scheduled %s",
    async (_, at) => {
      const { output, advanceTo, heard, oscillators } = setup()
      output.schedule(note(1))
      advanceTo(1.05)
      const suspended = output.suspend()
      expect(output.state).toBe("suspended")
      advanceTo(at)
      await settled()
      output.schedule(note(1.3))
      advanceTo(1.09)
      await suspended
      await output.resume()
      expect(output.state).toBe("running")
      advanceTo(1.35)
      for (const time of times(1.085, 1.5)) {
        oscillators.forEach((_, i) => expect(heard(i, time)).toBe(0))
      }
    }
  )

  test("never suspends the context once resume is called while a suspend waits for its fades", async () => {
    const { output, advanceTo, log } = setup()
    output.schedule(note(1))
    advanceTo(1.05)
    const suspended = output.suspend()
    await output.resume()
    advanceTo(1.09)
    await suspended
    expect(log).toEqual(["resume"])
    expect(output.state).toBe("running")
  })

  test("waits for a note a cancel is fading before it suspends the context", async () => {
    const { output, advanceTo, log, suspendedAt } = setup()
    const sound = output.schedule(note(1))
    advanceTo(1.1)
    sound.fade(0.015)
    advanceTo(1.101)
    const suspended = output.suspend()
    await settled()
    expect(log).toEqual([])
    advanceTo(1.135)
    await suspended
    expect(log).toEqual(["suspend"])
    expect(suspendedAt()).toBeGreaterThanOrEqual(1.135)
  })

  test.each(["interrupted", "suspended"] as const)(
    "stops waiting for its fades and suspends the context once the context goes %s on its own, since its notes can't end",
    async (state) => {
      const { output, advanceTo, setState, log } = setup()
      output.schedule(note(1))
      advanceTo(1.05)
      const suspended = output.suspend()
      await settled()
      setState(state)
      expect(await settledWithin(suspended)).toBe(true)
      expect(log).toEqual(["suspend"])
    }
  )

  test("suspends at once when its notes are over", async () => {
    const { output, advanceTo, log } = setup()
    output.schedule(note(1))
    advanceTo(1.3)
    expect(await settledWithin(output.suspend())).toBe(true)
    expect(log).toEqual(["suspend"])
  })

  test("suspends a context that isn't running at once, since its notes can't end", async () => {
    const { output, advanceTo, setState, log } = setup()
    output.schedule(note(1))
    advanceTo(1.05)
    setState("interrupted")
    expect(await settledWithin(output.suspend())).toBe(true)
    expect(log).toEqual(["suspend"])
  })
})
