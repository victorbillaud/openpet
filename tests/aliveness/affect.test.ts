import { smileDefaults } from "@openpet/behaviors"
import { affectChannels } from "@openpet/contract"
import type { Frame } from "@openpet/contract"
import {
  createState,
  step,
  type Creature,
  type LifecycleEvent,
} from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { at, run, type Log } from "../intents/log.ts"
import { fixtureNames, loadFixture, looksOf, replay } from "../replay/replay.ts"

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
  const { frames } = run(creature, 200, [
    [0, { type: "turn.started", id: "turn1" }],
  ])
  const held =
    creature.character!.baseline.energy +
    creature.appraisal!["turn.started"]!.energy!
  for (const frame of frames.slice(at(130), at(200))) {
    expect(frame.channels["affect.energy"]).toBeCloseTo(held, 6)
  }
})

describe("a long approval", () => {
  const baseline = creature.character!.baseline.energy
  const held = baseline + creature.appraisal!["turn.started"]!.energy!
  const energyOf = (frame: Frame) => frame.channels["affect.energy"]!
  /** The demo creature with its approval's hold capped at 60 s. */
  const capped: Creature = {
    ...creature,
    appraisal: {
      ...creature.appraisal,
      "approval.requested": {
        ...creature.appraisal!["approval.requested"]!,
        holdCapMs: 60_000,
      },
    },
  }
  const waiting: Log = [
    [0, { type: "turn.started", id: "turn1" }],
    [1, { type: "approval.requested", id: "a1" }],
  ]

  test("on approval-long, lets its turn's energy fall to the baseline from the approval's cap, keeps the eyes on the user, and holds it again once granted", () => {
    const fixture = loadFixture("approval-long")
    const { frames, sent, tickHz } = replay(creature, fixture, 7)
    const tickOf = (type: string) =>
      sent.find(({ event }) => event?.type === type)!.tick
    const requested = tickOf("approval.requested")
    const granted = tickOf("approval.granted")
    // The demo's approval has the default 2 min hold cap.
    for (const frame of frames.slice(requested + 150 * tickHz, granted)) {
      expect(Math.abs(energyOf(frame) - baseline)).toBeLessThan(0.05)
    }
    expect(energyOf(frames[granted + tickHz]!)).toBeCloseTo(held, 6)
    const pending = looksOf(creature, fixture).filter(
      (look) => look.tick > requested && look.tick < granted
    )
    expect(pending.length).toBeGreaterThan(100)
    expect(pending.filter((look) => look.rule !== 1)).toEqual([])
  })

  test("granted before its cap leaves its turn holding", () => {
    const { frames } = run(capped, 100, [
      ...waiting,
      [30, { type: "approval.granted", id: "a1" }],
    ])
    for (const frame of frames.slice(at(50), at(100))) {
      expect(energyOf(frame)).toBeCloseTo(held, 6)
    }
  })

  test.each(["approval.granted", "approval.denied"] as const)(
    "past its cap, lets its turn's energy fall, and %s holds it again",
    (type) => {
      const { frames } = run(capped, 120, [
        ...waiting,
        [100, { type, id: "a1" }],
      ])
      // The approval's cap is at 61 s. Both holds have fallen by 75 s.
      for (const frame of frames.slice(at(91), at(100))) {
        expect(Math.abs(energyOf(frame) - baseline)).toBeLessThan(0.05)
      }
      for (const frame of frames.slice(at(101), at(120))) {
        expect(energyOf(frame)).toBeCloseTo(held, 6)
      }
    }
  )

  test("granted while another of its agent's approvals waits past its cap, leaves the turn calm", () => {
    const { frames } = run(capped, 120, [
      ...waiting,
      [2, { type: "approval.requested", id: "a2" }],
      [100, { type: "approval.granted", id: "a1" }],
    ])
    for (const frame of frames.slice(at(101), at(120))) {
      expect(Math.abs(energyOf(frame) - baseline)).toBeLessThan(0.05)
    }
  })

  test("granted after its turn's own cap passed before its own, leaves the turn calm", () => {
    const shortTurn: Creature = {
      ...capped,
      appraisal: {
        ...capped.appraisal,
        "turn.started": {
          ...capped.appraisal!["turn.started"]!,
          holdCapMs: 30_000,
        },
      },
    }
    const { frames } = run(shortTurn, 120, [
      ...waiting,
      [100, { type: "approval.granted", id: "a1" }],
    ])
    for (const frame of frames.slice(at(101), at(120))) {
      expect(Math.abs(energyOf(frame) - baseline)).toBeLessThan(0.05)
    }
  })

  test("of a subagent calms its own turn, never the root's", () => {
    const { frames } = run(capped, 120, [
      [0, { type: "turn.started", id: "turn1" }],
      [1, { type: "turn.started", id: "turn2", agent: "sub" }],
      [2, { type: "approval.requested", id: "a1", agent: "sub" }],
    ])
    for (const frame of frames.slice(at(100), at(120))) {
      expect(energyOf(frame)).toBeCloseTo(held, 6)
    }
  })

  test("past its cap inside a skipped gap, has let its turn's energy fall from the cap", () => {
    let state = createState(capped, { seed: 7, tickHz: at(1) })
    const stepped = (
      events: LifecycleEvent[] = [],
      skippedTicks = 0
    ): number => {
      const next = step(capped, state, {
        events,
        intents: [],
        shown: [],
        skippedTicks,
      })
      state = next.state
      return energyOf(next.frame)
    }
    stepped([{ type: "turn.started", id: "turn1" }])
    for (let tick = 1; tick < at(1); tick++) stepped()
    stepped([{ type: "approval.requested", id: "a1" }])
    for (let tick = 0; tick < at(2); tick++) stepped()
    stepped([], at(100))
    let energy = 0
    for (let tick = 0; tick < at(1); tick++) energy = stepped()
    expect(Math.abs(energy - baseline)).toBeLessThan(0.05)
  })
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
