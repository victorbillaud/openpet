import { lipsync, sighDefaults, yawnDefaults } from "@openpet/behaviors"
import {
  clipDefaults,
  createState,
  step,
  type Clip,
  type Creature,
  type EngineState,
} from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"

const tickHz = 60
const clips = demo.clips!
const rest = (channel: string) => (channel === "face.eyeOpenness" ? 1 : 0)
const [smallestSize, largestSize] = clipDefaults.sizeBounds
const [smallestFactor, largestFactor] = clipDefaults.factorBounds

/** Every frame's channels, with `clip` cued at `size` and `factor` before the first tick. */
function played(clip: Clip, size: number, factor: number, ticks: number) {
  const creature: Creature = { behaviors: [], clips: { clip } }
  const state = createState(creature, { seed: 1, tickHz })
  let current: EngineState = {
    ...state,
    player: { ...state.player, play: { clip: "clip", size, factor, tick: 0 } },
  }
  return Array.from({ length: ticks }, () => {
    const next = step(creature, current)
    current = next.state
    return next.frame.channels
  })
}

describe.each(Object.entries(clips))("the demo's %s", (name, clip) => {
  test("picked once, returns to rest on its own within 2 s and stays there", () => {
    const creature: Creature = {
      behaviors: [],
      moments: {
        oops: {
          on: "tool.failed",
          counts: "tool.failed",
          atLeast: 1,
          cooldownMs: 0,
        },
      },
      clips: { [name]: clip },
      pools: { oops: { reactions: [name] } },
    }
    let state = createState(creature, { seed: 1, tickHz })
    const away: number[] = []
    for (let tick = 0; tick < 60 * tickHz; tick++) {
      const next = step(creature, state, {
        events: tick === 0 ? [{ type: "tool.failed", id: "t1" }] : [],
        intents: [],
        shown: [],
        skippedTicks: 0,
      })
      const atRest = Object.keys(clip.keys ?? {}).every(
        (channel) => next.frame.channels[channel] === rest(channel)
      )
      if (!atRest) away.push(tick)
      state = next.state
    }
    expect(away[0]).toBe(1)
    expect(away.at(-1)).toBeLessThan(2 * tickHz)
    expect(away).toHaveLength(away.at(-1)!)
  })

  test("never takes the eyes below the floor, at the largest size and factor", () => {
    for (const channels of played(
      clip,
      largestSize,
      largestFactor,
      2 * tickHz
    )) {
      expect(channels["face.eyeOpenness"] ?? 1).toBeGreaterThanOrEqual(
        clipDefaults.eyeFloor
      )
    }
  })

  test.runIf("face.eyeOpenness" in (clip.keys ?? {}))(
    "keeps its eyes moving until they are back open, at any size and factor",
    () => {
      for (const size of [smallestSize, 1, largestSize]) {
        for (const factor of clipDefaults.factorBounds) {
          const eyes = played(clip, size, factor, 2 * tickHz).map(
            (channels) => channels["face.eyeOpenness"]!
          )
          const back = eyes.indexOf(1)
          expect(back).toBeGreaterThan(0)
          for (let tick = 1; tick <= back; tick++) {
            expect(eyes[tick]).not.toBe(eyes[tick - 1])
          }
        }
      }
    }
  )

  test("leaves the breath alone, which breathing and a sigh can fill", () => {
    expect(clip.keys).not.toHaveProperty("face.breath")
  })
})

test("brighten leaves the eyes alone", () => {
  expect(clips.brighten!.keys).not.toHaveProperty("face.eyeOpenness")
})

// Provisional, no source: the margins keep each reaction from reading as
// another behavior's motion.
test("the smallest relief closes the eyes clearly further than a sigh's deepest droop", () => {
  const eyes = played(
    clips.relief!,
    smallestSize,
    smallestFactor,
    2 * tickHz
  ).map((channels) => channels["face.eyeOpenness"]!)
  expect(Math.min(...eyes)).toBeLessThanOrEqual(1 - sighDefaults.droop - 0.05)
})

test("the largest brighten opens the mouth less than half a full yawn", () => {
  const mouth = played(
    clips.brighten!,
    largestSize,
    largestFactor,
    2 * tickHz
  ).map((channels) => channels["face.mouthOpenness"]!)
  expect(Math.max(...mouth)).toBeLessThan(yawnDefaults.mouthOpenness / 2)
})

test("each demo clip expresses its direction", () => {
  expect(clips.wince!.toward.pleasantness).toBeLessThan(0)
  expect(clips.relief!.toward.pleasantness).toBeGreaterThan(0)
  expect(clips.brighten!.toward.pleasantness).toBeGreaterThan(0)
})

describe("brighten at the largest size and factor on the loudest syllable", () => {
  const creature: Creature = {
    behaviors: [lipsync()],
    babble: true,
    character: {
      baseline: { pleasantness: 0, energy: 0.5 },
      expressiveness: 1,
    },
    clips: { brighten: clips.brighten! },
  }
  const total = 200

  /** The mouth on every tick of a text shown at once on tick 0, with brighten cued at `cueAt`. */
  function mouthWith(cueAt?: number) {
    let state = createState(creature, { seed: 1, tickHz })
    const mouth: number[] = []
    const emphasized: { onset: number; ticks: number }[] = []
    for (let tick = 0; tick < total; tick++) {
      if (tick === cueAt) {
        state = {
          ...state,
          player: {
            ...state.player,
            play: {
              clip: "brighten",
              size: largestSize,
              factor: largestFactor,
              tick: 0,
            },
          },
        }
      }
      const next = step(creature, state, {
        events: [],
        intents: [],
        shown: tick === 0 ? [{ units: 200, ended: false }] : [],
        skippedTicks: 0,
      })
      for (const event of next.events) {
        if (event.kind === "syllable" && event.payload.role === "emphasized") {
          emphasized.push({
            onset: Math.round((event.timeMs * tickHz) / 1000),
            ticks: Math.round((event.payload.lengthMs * tickHz) / 1000),
          })
        }
      }
      mouth.push(next.frame.channels["face.mouthOpenness"]!)
      state = next.state
    }
    return { mouth, emphasized }
  }

  // What the code does today, not a rule: lipsync peaks at 0.55 × 1.5 and
  // brighten adds up to 0.3 × 1.25 × 1.1, so the mix pins the mouth at its
  // clamp. The motion expert accepts it for now, no longer than this.
  test("pins the mouth at its clamp of 1 for at most 6 ticks of the syllable", () => {
    const alone = mouthWith()
    const loudest = alone.emphasized.at(-1)!
    expect(Math.max(...alone.mouth)).toBeCloseTo(0.825, 12)
    let peak = 0
    let pinned = 0
    for (let cueAt = 1; cueAt < loudest.onset; cueAt++) {
      const during = mouthWith(cueAt).mouth.slice(
        loudest.onset,
        loudest.onset + loudest.ticks
      )
      peak = Math.max(peak, ...during)
      pinned = Math.max(pinned, during.filter((value) => value === 1).length)
    }
    expect(peak).toBe(1)
    expect(pinned).toBe(6)
  })
})
