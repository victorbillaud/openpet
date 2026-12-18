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
import { workDefaults } from "../../packages/core/src/work.ts"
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
  /** `capped` with approvals that add no energy, so the energy is the turn's. */
  const still: Creature = {
    ...capped,
    appraisal: {
      ...capped.appraisal,
      "approval.requested": {
        ...capped.appraisal!["approval.requested"]!,
        energy: 0,
      },
    },
  }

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
      const { frames } = run(capped, 180, [
        ...waiting,
        [100, { type, id: "a1" }],
      ])
      // The approval's cap is at 61 s. Both holds have fallen by 75 s.
      for (const frame of frames.slice(at(91), at(100))) {
        expect(Math.abs(energyOf(frame) - baseline)).toBeLessThan(0.05)
      }
      // The turn holds to its own cap again, not to the approval's.
      for (const frame of frames.slice(at(101), at(180))) {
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

  // At 55 s the turn still falls when the approval's cap passes at 61 s.
  test.each([30_000, 55_000])(
    "granted after its turn's own cap, %i ms, passed before its own, leaves the turn calm",
    (holdCapMs) => {
      const shortTurn: Creature = {
        ...capped,
        appraisal: {
          ...capped.appraisal,
          "turn.started": {
            ...capped.appraisal!["turn.started"]!,
            holdCapMs,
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
    }
  )

  test("granted while another of its agent's approvals waits short of its cap, holds the turn again", () => {
    const both: Log = [
      ...waiting,
      [90, { type: "approval.requested", id: "a2" }],
    ]
    const without = run(capped, 120, both).frames.map(energyOf)
    const granted = run(capped, 120, [
      ...both,
      [100, { type: "approval.granted", id: "a1" }],
    ]).frames.map(energyOf)
    for (let tick = at(101); tick < at(120); tick++) {
      expect(granted[tick]! - without[tick]!).toBeCloseTo(held - baseline, 6)
    }
  })

  test("granted while its turn still falls from the cap, lifts the turn from where it was", () => {
    const energies = run(still, 80, [
      ...waiting,
      [64, { type: "approval.granted", id: "a1" }],
    ]).frames.map(energyOf)
    expect(energies[at(64) - 1]).toBeLessThan(held - 0.01)
    for (let tick = at(64); tick < at(66); tick++) {
      expect(energies[tick]).toBeGreaterThanOrEqual(energies[tick - 1]!)
    }
    for (const energy of energies.slice(at(66), at(80))) {
      expect(energy).toBeCloseTo(held, 6)
    }
  })

  test("granted, holds its own agent's turn again, never a subagent's whose approval still waits", () => {
    const { frames } = run(capped, 120, [
      ...waiting,
      [1, { type: "turn.started", id: "turn2", agent: "sub" }],
      [2, { type: "approval.requested", id: "a2", agent: "sub" }],
      [100, { type: "approval.granted", id: "a1" }],
    ])
    for (const frame of frames.slice(at(101), at(120))) {
      expect(energyOf(frame)).toBeCloseTo(held, 6)
    }
  })

  test("dropped from the open work by the cap on open approvals, holds the turn again", () => {
    const crowd: Log = Array.from({ length: workDefaults.maxOpen }, (_, i) => [
      100,
      { type: "approval.requested", id: `b${i}` },
    ])
    const { frames } = run(still, 150, [...waiting, ...crowd])
    for (const frame of frames.slice(at(101), at(150))) {
      expect(energyOf(frame)).toBeCloseTo(held, 6)
    }
  })

  test("after holding its turn again, leaves calm a turn whose fresh cap passed before a second approval's", () => {
    const shortTurn: Creature = {
      ...capped,
      appraisal: {
        ...capped.appraisal,
        "turn.started": {
          ...capped.appraisal!["turn.started"]!,
          holdCapMs: 100_000,
        },
      },
    }
    // The turn holds again at 70 s and falls from 170 s, before a2's cap at 210 s.
    const twice: Log = [
      ...waiting,
      [70, { type: "approval.granted", id: "a1" }],
      [150, { type: "approval.requested", id: "a2" }],
    ]
    const without = run(shortTurn, 240, twice).frames.map(energyOf)
    const granted = run(shortTurn, 240, [
      ...twice,
      [220, { type: "approval.granted", id: "a2" }],
    ]).frames.map(energyOf)
    expect(granted.slice(at(220))).toEqual(without.slice(at(220)))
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

  /**
   * The turn at 0 and the approval at 1 s, ticked through 3 s, then `gap` s
   * skipped with `events` on the wake tick. The energy of the wake tick and of
   * the `after` s that follow.
   */
  const acrossGap = (
    events: LifecycleEvent[],
    gap: number,
    after: number
  ): number[] => {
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
    const energies = [stepped(events, at(gap))]
    for (let tick = 0; tick < at(after); tick++) energies.push(stepped())
    return energies
  }

  /**
   * `still` stepped through `log` to `from` s, then woken at `to` s: the energy
   * of the wake tick and of the `after` s that follow.
   */
  const woken = (log: Log, from: number, to: number, after: number) => {
    let state = createState(still, { seed: 7, tickHz: at(1) })
    const stepped = (events: LifecycleEvent[], skippedTicks = 0) => {
      const next = step(still, state, {
        events,
        intents: [],
        shown: [],
        skippedTicks,
      })
      state = next.state
      return energyOf(next.frame)
    }
    for (let tick = 0; tick < at(from); tick++) {
      stepped(
        log.flatMap(([s, input]) =>
          at(s) === tick && "type" in input ? [input] : []
        )
      )
    }
    const energies = [stepped([], at(to) - at(from))]
    for (let tick = 0; tick < at(after); tick++) energies.push(stepped([]))
    return energies
  }

  test("with two of its agent's approvals past their caps inside one skipped gap, lets its turn fall from the earlier cap", () => {
    const one = woken(waiting, 6, 70, 5)
    const two = woken(
      [...waiting, [5, { type: "approval.requested", id: "a2" }]],
      6,
      70,
      5
    )
    expect(two).toEqual(one)
  })

  test("past its cap inside a skipped gap, has let its turn's energy fall from the cap", () => {
    const energies = acrossGap([], 100, 1)
    expect(Math.abs(energies.at(-1)! - baseline)).toBeLessThan(0.05)
  })

  test("granted on the wake tick of a skipped gap across its cap, holds its turn once", () => {
    const energies = acrossGap(
      [{ type: "approval.granted", id: "a1" }],
      100,
      30
    )
    // The shown affect leaves the gap where it was before it, at the rate cap.
    for (const energy of energies.slice(at(1))) {
      expect(energy).toBeLessThanOrEqual(held + 1e-9)
    }
    expect(energies.at(-1)).toBeCloseTo(held, 6)
  })

  test("its turn ending on the wake tick of a skipped gap across its cap, leaves the turn's energy fallen", () => {
    const energies = acrossGap([{ type: "turn.ended", id: "turn1" }], 100, 2)
    for (const energy of energies.slice(at(1))) {
      expect(energy).toBeLessThanOrEqual(baseline + 1e-9)
    }
  })

  test("granted on its cap tick, holds its turn once", () => {
    const { frames } = run(capped, 120, [
      ...waiting,
      [61, { type: "approval.granted", id: "a1" }],
    ])
    // The approval's own impulse has fallen from its cap by 75 s.
    for (const frame of frames.slice(at(75), at(120))) {
      expect(energyOf(frame)).toBeLessThanOrEqual(held + 1e-9)
    }
    expect(energyOf(frames[at(120) - 1]!)).toBeCloseTo(held, 6)
  })

  test("two of its agent's approvals past their caps, granted on one tick, hold the turn once", () => {
    const { frames } = run(capped, 120, [
      ...waiting,
      [2, { type: "approval.requested", id: "a2" }],
      [100, { type: "approval.granted", id: "a1" }],
      [100, { type: "approval.granted", id: "a2" }],
    ])
    for (const frame of frames.slice(at(100), at(120))) {
      expect(energyOf(frame)).toBeLessThanOrEqual(held + 1e-9)
    }
    expect(energyOf(frames[at(120) - 1]!)).toBeCloseTo(held, 6)
  })

  test("granted while its turn still falls from the cap, never lifts energy above what the wait held before it", () => {
    const { frames } = run(capped, 120, [
      ...waiting,
      [62, { type: "approval.granted", id: "a1" }],
    ])
    const plateau = Math.max(...frames.slice(at(30), at(60)).map(energyOf))
    for (const frame of frames.slice(at(62), at(120))) {
      expect(energyOf(frame)).toBeLessThanOrEqual(plateau + 1e-9)
    }
  })

  test("granted just after another of its agent's approvals passed its cap, changes nothing", () => {
    const twice: Log = [
      ...waiting,
      [2, { type: "approval.requested", id: "a2" }],
    ]
    const without = run(capped, 100, twice).frames.map(energyOf)
    const granted = run(capped, 100, [
      ...twice,
      [63, { type: "approval.granted", id: "a1" }],
    ]).frames.map(energyOf)
    expect(granted.slice(at(63))).toEqual(without.slice(at(63)))
  })

  test("after holding its turn again, a second long approval in the turn calms it, and holds it again once granted", () => {
    const shortTurn: Creature = {
      ...capped,
      appraisal: {
        ...capped.appraisal,
        "turn.started": {
          ...capped.appraisal!["turn.started"]!,
          holdCapMs: 200_000,
        },
      },
    }
    const { frames } = run(shortTurn, 300, [
      ...waiting,
      [100, { type: "approval.granted", id: "a1" }],
      [180, { type: "approval.requested", id: "a2" }],
      [260, { type: "approval.granted", id: "a2" }],
    ])
    for (const frame of frames.slice(at(255), at(260))) {
      expect(Math.abs(energyOf(frame) - baseline)).toBeLessThan(0.05)
    }
    for (const frame of frames.slice(at(261), at(300))) {
      expect(energyOf(frame)).toBeCloseTo(held, 6)
    }
  })

  test("granted past its cap, adds no energy to a turn that doesn't hold", () => {
    const turn = capped.appraisal!["turn.started"]!
    const unheld = {
      energy: turn.energy!,
      pleasantness: turn.pleasantness ?? 0,
    }
    const loose: Creature = {
      ...capped,
      appraisal: { ...capped.appraisal, "turn.started": unheld },
    }
    const without = run(loose, 120, waiting).frames.map(energyOf)
    const granted = run(loose, 120, [
      ...waiting,
      [100, { type: "approval.granted", id: "a1" }],
    ]).frames.map(energyOf)
    expect(granted.slice(at(100))).toEqual(without.slice(at(100)))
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
