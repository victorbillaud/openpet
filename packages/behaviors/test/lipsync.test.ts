import { faceProfile, msToTicks, type Babble } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { lipsync, lipsyncDefaults, type LipsyncOptions } from "../src/index.ts"

const tickHz = 60
const { parted, passingPeak, endingPeak, emphasizedPeak } = lipsyncDefaults
const opening = msToTicks(lipsyncDefaults.openMs, tickHz)

type Role = Babble["syllables"][number]["role"]

function mouthAt(
  babble: Babble,
  energy = 0,
  options: Partial<LipsyncOptions> = {}
) {
  const behavior = lipsync(options)
  const next = behavior.step(behavior.init(1, tickHz), {
    tickHz,
    holding: false,
    babble,
    attention: { target: "user", x: 0, y: 0 },
    affect: { pleasantness: 0, energy },
    breath: 0,
    eyeOpenness: 1,
    gaze: { x: 0, y: 0 },
  })
  expect(next.state).toBeNull()
  return next.values["face.mouthOpenness"]!
}

const sounding = (
  k: number,
  ticks: number,
  role: Role = "passing"
): Babble => ({
  speaking: true,
  syllables: [{ startsIn: -k, ticks, role }],
})

/** The mouth on every tick of one syllable, from its onset. */
const envelope = (ticks: number, role: Role = "passing", energy = 0) =>
  Array.from({ length: ticks }, (_, k) =>
    mouthAt(sounding(k, ticks, role), energy)
  )

describe("lipsync", () => {
  test("rests when nothing is planned", () => {
    expect(mouthAt({ speaking: false, syllables: [] })).toBe(0)
  })

  test("holds the mouth parted while an utterance is planned and no syllable sounds", () => {
    expect(mouthAt({ speaking: true, syllables: [] })).toBe(parted)
    expect(
      mouthAt({
        speaking: true,
        syllables: [{ startsIn: 4, ticks: 8, role: "passing" }],
      })
    ).toBe(parted)
  })

  test("holds it parted while a published syllable is still to come, once nothing more is planned", () => {
    expect(
      mouthAt({
        speaking: false,
        syllables: [{ startsIn: 1, ticks: 8, role: "ending" }],
      })
    ).toBe(parted)
  })

  test.each([6, 7, 9, 12, 16])(
    "opens above the floor on a %i-tick syllable's first tick, peaks on its opening's last, and is back at the floor on its own last tick",
    (ticks) => {
      const mouth = envelope(ticks)
      expect(mouth[0]).toBeGreaterThan(parted)
      for (let k = 1; k < opening; k++) {
        expect(mouth[k]).toBeGreaterThan(mouth[k - 1]!)
      }
      expect(mouth[opening - 1]).toBeCloseTo(passingPeak, 12)
      for (let k = opening; k < ticks; k++) {
        expect(mouth[k]).toBeLessThan(mouth[k - 1]!)
      }
      expect(mouth[ticks - 1]).toBe(parted)
    }
  )

  test("opens in 40 to 60 ms", () => {
    expect(opening * (1000 / tickHz)).toBeGreaterThanOrEqual(40)
    expect(opening * (1000 / tickHz)).toBeLessThanOrEqual(60)
  })

  test.each<[Role, number]>([
    ["passing", passingPeak],
    ["ending", endingPeak],
    ["emphasized", emphasizedPeak],
  ])("peaks a %s syllable at %d at the resting energy", (role, peak) => {
    expect(Math.max(...envelope(10, role))).toBeCloseTo(peak, 12)
  })

  test("peaks between 0.35 and 0.55 before energy, emphasis highest and passing lowest", () => {
    expect(passingPeak).toBeGreaterThanOrEqual(0.35)
    expect(emphasizedPeak).toBeLessThanOrEqual(0.55)
    expect(passingPeak).toBeLessThan(endingPeak)
    expect(endingPeak).toBeLessThan(emphasizedPeak)
  })

  test.each([
    [-1, 0.5],
    [-0.5, 0.5],
    [-0.2, 0.8],
    [0, 1],
    [0.25, 1.25],
    [0.5, 1.5],
    [1, 1.5],
  ])(
    "scales the peak by the energy within the clamp: at energy %d, by %d",
    (energy, scale) => {
      for (const [role, peak] of [
        ["passing", passingPeak],
        ["emphasized", emphasizedPeak],
      ] as const) {
        expect(Math.max(...envelope(10, role, energy))).toBeCloseTo(
          peak * scale,
          12
        )
      }
    }
  )

  test("scales by a tuned energy gain", () => {
    expect(
      mouthAt(sounding(opening - 1, 10), 0.1, { energyGain: 2 })
    ).toBeCloseTo(passingPeak * 1.2, 12)
  })

  test("never scales the floor", () => {
    expect(mouthAt({ speaking: true, syllables: [] }, 1)).toBe(parted)
    expect(mouthAt(sounding(9, 10), -1)).toBe(parted)
  })

  test("shows the later of two syllables that sound at once", () => {
    const later = { startsIn: 0, ticks: 10, role: "emphasized" } as const
    expect(
      mouthAt({
        speaking: true,
        syllables: [{ startsIn: -6, ticks: 10, role: "passing" }, later],
      })
    ).toBe(mouthAt({ speaking: true, syllables: [later] }))
  })

  test.each<[string, Partial<LipsyncOptions>]>([
    ["no floor", { parted: 0 }],
    ["a peak at the floor at half energy", { passingPeak: 0.08 }],
    ["a peak past the channel", { emphasizedPeak: 1.1 }],
    ["an infinite gain", { energyGain: Infinity }],
    ["no opening", { openMs: 0 }],
    ["a peak that isn't a number", { endingPeak: NaN }],
  ])("rejects %s", (_, options) => {
    expect(() => lipsync(options)).toThrow(RangeError)
  })

  test("is an overlay on the mouth's openness alone: not a reflex, claiming nothing", () => {
    const behavior = lipsync()
    expect(behavior.name).toBe("lipsync")
    expect(behavior.channels).toEqual({
      "face.mouthOpenness": faceProfile.channels["face.mouthOpenness"],
    })
    expect(behavior.base).toBeUndefined()
    expect(behavior.claims).toBeUndefined()
  })
})
