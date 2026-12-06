import { describe, expect, test } from "vitest"
import { smile, smileDefaults } from "../src/index.ts"

const tickHz = 60

function curveAt(pleasantness: number, pleasantnessGain?: number) {
  const behavior = smile(
    pleasantnessGain === undefined ? {} : { pleasantnessGain }
  )
  const { values } = behavior.step(behavior.init(1, tickHz), {
    tickHz,
    holding: false,
    babble: { speaking: false, syllables: [] },
    attention: { target: "user", x: 0, y: 0 },
    affect: { pleasantness, energy: 0.8 },
  })
  return values["face.mouthCurve"]!
}

describe("smile", () => {
  test("writes 0 at neutral pleasantness", () => {
    expect(curveAt(0)).toBe(0)
  })

  test.each([0.01, 0.1, 0.2])(
    "smiles at pleasantness %d, by the gain",
    (pleasantness) => {
      expect(curveAt(pleasantness)).toBeCloseTo(
        smileDefaults.pleasantnessGain * pleasantness,
        12
      )
    }
  )

  test.each([-0.01, -0.1, -0.2])(
    "frowns at pleasantness %d, by the gain",
    (pleasantness) => {
      expect(curveAt(pleasantness)).toBeCloseTo(
        smileDefaults.pleasantnessGain * pleasantness,
        12
      )
    }
  )

  test.each([
    [0.5, 1],
    [1, 1],
    [-0.5, -1],
    [-1, -1],
  ])("clamps pleasantness %d to %d", (pleasantness, curve) => {
    expect(curveAt(pleasantness)).toBe(curve)
  })

  test("reads the absolute pleasantness, so a content creature smiles at rest", () => {
    expect(curveAt(0.1)).toBeGreaterThan(0)
  })

  test("takes a tuned gain", () => {
    expect(curveAt(0.1, 2)).toBeCloseTo(0.2, 12)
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

  test("is an overlay: not a reflex, claiming nothing", () => {
    const behavior = smile()
    expect(behavior.base).toBeUndefined()
    expect(behavior.claims).toBeUndefined()
  })
})
