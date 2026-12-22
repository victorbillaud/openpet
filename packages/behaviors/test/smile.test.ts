import { describe, expect, test } from "vitest"
import { smile, smileDefaults, type SmileOptions } from "../src/index.ts"

const tickHz = 60

function curveAt(pleasantness: number, options: Partial<SmileOptions> = {}) {
  const behavior = smile(options)
  const { values } = behavior.step(behavior.init(1, tickHz), {
    tickHz,
    holding: false,
    babble: { speaking: false, syllables: [] },
    attention: { target: "user", x: 0, y: 0 },
    affect: { pleasantness, energy: 0.8 },
    breath: 0,
    eyeOpenness: 1,
    gaze: { x: 0, y: 0 },
  })
  return values["face.mouthCurve"]!
}

const { pleasantnessGain, limit } = smileDefaults
/** Where the gain alone would reach the channel's edge. */
const edge = 1 / pleasantnessGain

describe("smile", () => {
  test("writes 0 at neutral pleasantness", () => {
    expect(curveAt(0)).toBe(0)
  })

  test.each([0.01, 0.05, 0.1, -0.01, -0.05, -0.1])(
    "follows pleasantness %d by the gain, through the demo's resting smile",
    (pleasantness) => {
      expect(curveAt(pleasantness)).toBeCloseTo(
        pleasantnessGain * pleasantness,
        12
      )
    }
  )

  test.each([0.15, 0.2, -0.15, -0.2])(
    "eases at pleasantness %d, short of the gain and of its limit",
    (pleasantness) => {
      const curve = Math.abs(curveAt(pleasantness))
      expect(curve).toBeLessThan(pleasantnessGain * Math.abs(pleasantness))
      expect(curve).toBeLessThan(limit)
      expect(curve).toBeGreaterThan(pleasantnessGain * 0.1)
    }
  )

  test.each([edge, 0.5, 1, -edge, -0.5, -1])(
    "holds pleasantness %d at its limit, from where the gain alone would reach the edge",
    (pleasantness) => {
      expect(curveAt(pleasantness)).toBeCloseTo(
        Math.sign(pleasantness) * limit,
        12
      )
    }
  )

  test("never changes its slope suddenly, from a frown's limit to a smile's", () => {
    const step = 0.001
    const curves = Array.from({ length: 1001 }, (_, i) =>
      curveAt(-0.5 + i * step)
    )
    const slopes = curves
      .slice(1)
      .map((curve, i) => (curve - curves[i]!) / step)
    const changes = slopes
      .slice(1)
      .map((slope, i) => Math.abs(slope - slopes[i]!))
    expect(Math.max(...changes)).toBeLessThan(0.1)
    expect(Math.max(...slopes)).toBeLessThanOrEqual(pleasantnessGain + 1e-9)
    expect(Math.min(...slopes)).toBeGreaterThanOrEqual(0)
  })

  test("takes a tuned limit, easing from twice it less the edge", () => {
    expect(curveAt(0.2, { limit: 0.9 })).toBeCloseTo(0.8, 12)
    expect(curveAt(0.22, { limit: 0.9 })).toBeLessThan(0.88)
    expect(curveAt(edge, { limit: 0.9 })).toBeCloseTo(0.9, 12)
  })

  test("reads the absolute pleasantness, so a content creature smiles at rest", () => {
    expect(curveAt(0.1)).toBeGreaterThan(0)
  })

  test("takes a tuned gain", () => {
    expect(curveAt(0.1, { pleasantnessGain: 2 })).toBeCloseTo(0.2, 12)
  })

  test("ignores energy and its own state: the same affect gives the same curve", () => {
    const behavior = smile()
    let state = behavior.init(3, tickHz)
    const curves = new Set<number>()
    for (let tick = 0; tick < 100; tick++) {
      const next = behavior.step(state, {
        tickHz,
        holding: false,
        babble: { speaking: false, syllables: [] },
        attention: { target: "user", x: 0, y: 0 },
        affect: { pleasantness: 0.12, energy: tick / 100 },
        breath: 0,
        eyeOpenness: 1,
        gaze: { x: 0, y: 0 },
      })
      curves.add(next.values["face.mouthCurve"]!)
      state = next.state
    }
    expect([...curves]).toEqual([curveAt(0.12)])
  })

  test.each([
    ["a negative gain", -1],
    ["no gain", 0],
    ["an infinite gain", Infinity],
  ])("rejects %s: the smile can be tuned, not switched off", (_, gain) => {
    expect(() => smile({ pleasantnessGain: gain })).toThrow()
  })

  test.each([
    ["a limit at the channel's edge, which brings the corner back", 1],
    ["a limit past the edge", 1.2],
    ["a limit under half the edge, with no straight part", 0.4],
    ["no limit", Number.NaN],
  ])("rejects %s", (_, limit) => {
    expect(() => smile({ limit })).toThrow()
  })

  test("is an overlay: not a reflex, claiming nothing", () => {
    const behavior = smile()
    expect(behavior.base).toBeUndefined()
    expect(behavior.claims).toBeUndefined()
  })
})
