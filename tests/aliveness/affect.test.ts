import { smileDefaults } from "@openpet/behaviors"
import { affectChannels } from "@openpet/contract"
import type { Creature } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { at, run, type Log } from "../intents/log.ts"
import { fixtureNames, loadFixture, replay } from "../replay/replay.ts"

const roundingSlack = 1 + 1e-12

const expressive: Creature = {
  ...creature,
  character: { ...creature.character!, expressiveness: 4 },
}

/** Reactions move the mouth faster than the smile, so these leave them out. */
const creatures: [string, Creature][] = [
  ["the demo creature", { ...creature, pools: {} }],
  ["the demo creature at expressiveness 4", { ...expressive, pools: {} }],
]

const valuesOf = (subject: Creature, name: string) => {
  const { frames, tickHz } = replay(subject, loadFixture(name), 7)
  return {
    tickHz,
    channels: Object.keys(affectChannels).map(
      (channel) =>
        [channel, frames.map((frame) => frame.channels[channel]!)] as const
    ),
    mouthCurve: frames.map((frame) => frame.channels["face.mouthCurve"]!),
  }
}

const largestStepOf = (values: readonly number[]) =>
  values.reduce(
    (largest, value, i) =>
      i > 0 ? Math.max(largest, Math.abs(value - values[i - 1]!)) : largest,
    0
  )

describe.each(creatures)("%s", (_, subject) => {
  describe.each(fixtureNames())("replaying %s", (name) => {
    const { tickHz, channels, mouthCurve } = valuesOf(subject, name)
    const rateCap = 1 / tickHz

    test("the smile never jumps: no frame moves it more than its gain times the rate cap", () => {
      expect(mouthCurve.every((value) => Math.abs(value) <= 1)).toBe(true)
      expect(largestStepOf(mouthCurve)).toBeLessThanOrEqual(
        smileDefaults.pleasantnessGain * rateCap * roundingSlack
      )
    })

    test.each(channels)(
      "%s never jumps: no frame moves it more than the rate cap",
      (_, values) => {
        let largestStep = 0
        let largest = 0
        values.forEach((value, i) => {
          largest = Math.max(largest, Math.abs(value))
          if (i > 0) {
            largestStep = Math.max(
              largestStep,
              Math.abs(value - values[i - 1]!)
            )
          }
        })
        expect(largestStep).toBeLessThanOrEqual(rateCap * roundingSlack)
        expect(largest).toBeLessThanOrEqual(1)
      }
    )
  })
})

test("the expressive creature reaches the ±1 clamp in some replay", () => {
  const reached = fixtureNames().some((name) =>
    valuesOf(expressive, name).channels.some(([, values]) =>
      values.some((value) => Math.abs(value) === 1)
    )
  )
  expect(reached).toBe(true)
}, 60_000)

test("a held turn and approval keep energy at the baseline plus their impulses, not more", () => {
  const { frames, tickHz } = replay(creature, loadFixture("approval-wait"), 7)
  const baseline = creature.character!.baseline.energy
  const held =
    creature.appraisal!["turn.started"]!.energy! +
    creature.appraisal!["approval.requested"]!.energy!
  // The tool impulses are gone by 26 s, and the approval's hold ends at its 2 min cap.
  for (const frame of frames.slice(26 * tickHz, 130 * tickHz)) {
    const energy = frame.channels["affect.energy"]!
    expect(energy).toBeLessThanOrEqual(baseline + held + 1e-12)
    expect(energy).toBeGreaterThan(baseline + held - 0.01)
  }
})

test("a turn past the default 2 min cap holds its energy until it ends", () => {
  const { frames, tickHz } = replay(creature, loadFixture("approval-wait"), 7)
  const held =
    creature.character!.baseline.energy +
    creature.appraisal!["turn.started"]!.energy!
  // The approval's hold fell by 145 s, and the turn runs to 330 s.
  for (const frame of frames.slice(240 * tickHz, 314 * tickHz)) {
    expect(frame.channels["affect.energy"]).toBeCloseTo(held, 6)
  }
})

test("a failure no bigger than the mood it lands in shows nothing new: the frame shows the further of the two, not their sum", () => {
  const streak: Log = Array.from({ length: 60 }, (_, i) => [
    i,
    { type: "tool.failed", id: `t${i}` },
  ])
  const alone = run(creature, 100, streak)
  const late = run(creature, 100, [
    ...streak,
    [80, { type: "tool.failed", id: "late" }],
  ])
  const failure = creature.appraisal!["tool.failed"]!
  const mood = alone.moods[at(80)]!
  // The streak's impulses are gone by 75 s, and its mood is still worse than one failure.
  expect(mood.pleasantness).toBeLessThan(failure.pleasantness!)
  expect(mood.energy).toBeGreaterThan(failure.energy!)
  expect(late.frames).toEqual(alone.frames)
})
