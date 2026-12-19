import {
  createState,
  feelLevels,
  step,
  type Affect,
  type Creature,
  type Intent,
} from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { loadFixture, stepInputsOf } from "../replay/replay.ts"
import { at, declaring, feel, run, tickHz, type Log, type Run } from "./log.ts"

type Dimension = keyof Affect

const baseline = creature.character!.baseline
const offsets = ({ frames }: Run, dimension: Dimension) =>
  frames.map(
    (frame) => frame.channels[`affect.${dimension}`]! - baseline[dimension]
  )

/**
 * On every frame where the observed affect alone moves the affect at least 0.1
 * from the baseline, the feel keeps it on that side and at least half as far,
 * except for the first `settle` ticks, while the rate cap carries the affect
 * there.
 */
function expectKept(
  observed: Run,
  felt: Run,
  dimension: Dimension,
  settle = 0
) {
  const alone = offsets(observed, dimension)
  const withFeel = offsets(felt, dimension)
  const first = alone.findIndex((offset) => Math.abs(offset) >= 0.1)
  const binding = alone.flatMap((offset, tick) =>
    Math.abs(offset) >= 0.1 && tick >= first + settle ? [tick] : []
  )
  const broken = binding.filter(
    (tick) =>
      withFeel[tick]! * Math.sign(alone[tick]!) <
      0.5 * Math.abs(alone[tick]!) - 1e-9
  )
  expect(binding.length).toBeGreaterThan(at(1))
  expect(broken).toEqual([])
  expect(
    binding.some((tick) => withFeel[tick] !== alone[tick]),
    "the feel moves the affect"
  ).toBe(true)
}

const opposing = declaring(["pleased", "calm", "concerned"], {
  ...creature,
  appraisal: {
    ...creature.appraisal,
    "tool.failed": { pleasantness: -0.3, energy: 0.3 },
  },
})

const against: [Dimension, Intent][] = [
  ["pleasantness", feel("pleased", "strongly")],
  ["energy", feel("calm", "strongly")],
]

describe.each(against)("on %s, %o", (dimension, intent) => {
  test.each([0.3, 2])(
    "can't flip a tool failure, felt %d s after it",
    (delay) => {
      const failure: Log = [[1, { type: "tool.failed", id: "t1" }]]
      expectKept(
        run(opposing, 20, failure),
        run(opposing, 20, [...failure, [1 + delay, intent]]),
        dimension
      )
    }
  )

  test("gives way to a tool failure within half a second when felt first", () => {
    const failure: Log = [[1.5, { type: "tool.failed", id: "t1" }]]
    expectKept(
      run(opposing, 20, failure),
      run(opposing, 20, [[1, intent], ...failure]),
      dimension,
      at(0.5)
    )
  })

  test("can't flip the mood an error streak left", () => {
    const streak: Log = Array.from({ length: 60 }, (_, i) => [
      i,
      { type: "tool.failed", id: `t${i}` },
    ])
    const observed = run(opposing, 100, streak)
    const mood = observed.moods[at(80)]!
    expect(mood.pleasantness).toBeLessThan(-0.1)
    expect(mood.energy).toBeGreaterThan(0.1)
    expectKept(
      observed,
      run(opposing, 100, [...streak, [80, intent]]),
      dimension
    )
  })
})

test("calm, strongly, can't flip a working turn's energy", () => {
  const subject = declaring(["calm"])
  const turn: Log = [
    [0, { type: "turn.started", id: "turn1" }],
    [20, { type: "turn.ended", id: "turn1" }],
  ]
  const observed = run(subject, 25, turn)
  expect(offsets(observed, "energy")[at(10)]).toBeCloseTo(0.15, 12)
  expectKept(
    observed,
    run(subject, 25, [...turn, [2, feel("calm", "strongly")]]),
    "energy"
  )
})

describe.each([1, 0.5])(
  "concerned, clearly, against a success, at expressiveness %d",
  (expressiveness) => {
    const subject: Creature = declaring(["concerned"], {
      ...creature,
      character: { ...creature.character!, expressiveness },
    })
    const hold = (log: Log, from = subject) =>
      offsets(run(from, 1, log), "pleasantness").slice(at(0.4))
    const clearly = 0.2 * expressiveness

    test("an observed affect under the creature's slightly shows in full, plus the feel", () => {
      const success: Log = [[0, { type: "tool.succeeded", id: "t1" }]]
      const observed = 0.05 * expressiveness
      const felt = hold([...success, [0, feel("concerned", "clearly")]])
      for (const offset of hold(success)) {
        expect(offset).toBeCloseTo(observed, 12)
      }
      for (const offset of felt) {
        expect(offset).toBeCloseTo(observed - clearly, 12)
      }
    })

    test("an observed affect at the creature's slightly keeps half of it", () => {
      const bigger: Creature = {
        ...subject,
        appraisal: {
          ...subject.appraisal,
          "tool.succeeded": { pleasantness: 0.1 },
        },
      }
      const success: Log = [[0, { type: "tool.succeeded", id: "t1" }]]
      const observed = 0.1 * expressiveness
      const felt = hold([...success, [0, feel("concerned", "clearly")]], bigger)
      for (const offset of hold(success, bigger)) {
        expect(offset).toBeCloseTo(observed, 12)
      }
      for (const offset of felt) expect(offset).toBeCloseTo(observed / 2, 12)
    })
  }
)

test("a fresh failure binds by its own size, even when a success nets it under the minimum", () => {
  const subject = declaring(["pleased"])
  const log: Log = [
    [0, { type: "tool.succeeded", id: "t1" }],
    [0.5, { type: "tool.failed", id: "t2" }],
  ]
  const observed = offsets(run(subject, 3, log), "pleasantness")
  const felt = offsets(
    run(subject, 3, [...log, [0.75, feel("pleased", "strongly")]]),
    "pleasantness"
  )
  // Both hold at full size from 0.75 s, once the failure has risen, to 1 s,
  // and the rate cap has caught up by 0.85 s.
  for (let tick = at(0.85); tick < at(1); tick++) {
    expect(observed[tick]).toBeLessThan(-0.045)
    expect(felt[tick]).toBeCloseTo(observed[tick]!, 12)
  }
})

test("two failures that net past one alone keep half of the net", () => {
  const subject = declaring(["pleased"])
  const log: Log = [
    [0, { type: "tool.failed", id: "t1" }],
    [0.5, { type: "tool.failed", id: "t2" }],
  ]
  const observed = offsets(run(subject, 3, log), "pleasantness")
  const felt = offsets(
    run(subject, 3, [...log, [0.75, feel("pleased", "strongly")]]),
    "pleasantness"
  )
  // The second, a repeat, adds half of the first. Both have risen by 0.75 s,
  // and the rate cap has caught up by 0.85 s.
  for (let tick = at(0.85); tick < at(2); tick++) {
    expect(observed[tick]).toBeLessThan(-0.14)
    expect(felt[tick]).toBeCloseTo(observed[tick]! / 2, 12)
  }
})

describe("a remembered event", () => {
  const subject = declaring(["pleased", "concerned"])
  const pleased = feel("pleased", "strongly")
  const failure: Log = [[1, { type: "tool.failed", id: "t1" }]]
  /** When the failure's fact is gone, in seconds. */
  const forgotten =
    run(subject, 2, failure).state.memory.find(
      ({ key }) => key.kind === "event"
    )!.until / tickHz

  test("holds a feel back after its impulse has fallen, until its fact expires", () => {
    const observed = offsets(run(subject, 25, failure), "pleasantness")
    const felt = offsets(
      run(subject, 25, [...failure, [17, pleased]]),
      "pleasantness"
    )
    for (let tick = at(17); tick < at(forgotten); tick++) {
      expect(felt[tick]).toBeCloseTo(observed[tick]!, 12)
    }
    expect(
      felt[at(forgotten + 0.5)]! - observed[at(forgotten + 0.5)]!
    ).toBeGreaterThan(0.1)
  })

  test("never holds back a feel its own way", () => {
    const observed = offsets(run(subject, 25, failure), "pleasantness")
    const felt = offsets(
      run(subject, 25, [...failure, [17, feel("concerned", "clearly")]]),
      "pleasantness"
    )
    expect(felt[at(18.5)]! - observed[at(18.5)]!).toBeLessThan(-0.1)
  })

  test("frees the feel once a success releases it", () => {
    const recovery: Log = [
      ...failure,
      [1.5, { type: "tool.started", id: "t2" }],
      [3, { type: "tool.succeeded", id: "t2" }],
    ]
    const observed = offsets(run(subject, 8, recovery), "pleasantness")
    const felt = offsets(
      run(subject, 8, [...recovery, [5, pleased]]),
      "pleasantness"
    )
    expect(felt[at(6)]! - observed[at(6)]!).toBeGreaterThan(0.1)
  })

  test("of a success binds a feel against it, at least by the creature's slightly", () => {
    const remembering: Creature = {
      ...declaring(["concerned"]),
      moments: {
        ...creature.moments,
        going: {
          on: "tool.succeeded",
          counts: "tool.succeeded",
          atLeast: 3,
          cooldownMs: 0,
        },
      },
    }
    const success: Log = [[1, { type: "tool.succeeded", id: "t1" }]]
    const concerned = feel("concerned", "clearly")
    const observed = offsets(run(remembering, 25, success), "pleasantness")
    const felt = offsets(
      run(remembering, 25, [...success, [17, concerned]]),
      "pleasantness"
    )
    for (let tick = at(17); tick < at(forgotten); tick++) {
      expect(felt[tick]).toBeCloseTo(observed[tick]!, 12)
    }
  })
})

test("on failure-fades-under-feel, pleasantness never shows past what the observed affect allows while the failure is remembered", () => {
  const fixture = loadFixture("failure-fades-under-feel")
  const least = feelLevels.slightly * creature.character!.expressiveness
  /** A bound part keeps half of itself. */
  const floor = -least / 2
  const replayed = (keepIntents: boolean) => {
    let state = createState(creature, { seed: 7, tickHz })
    const shown: number[] = []
    const remembered: boolean[] = []
    for (const input of stepInputsOf(creature, fixture, tickHz)) {
      const next = step(
        creature,
        state,
        keepIntents ? input : { ...input, intents: [] }
      )
      state = next.state
      shown.push(
        next.frame.channels["affect.pleasantness"]! - baseline.pleasantness
      )
      remembered.push(
        state.memory.some(
          ({ key }) => key.kind === "event" && key.name === "tool.failed"
        )
      )
    }
    return { shown, remembered }
  }
  const felt = replayed(true)
  const observed = replayed(false).shown
  const living = felt.remembered.flatMap((is, tick) => (is ? [tick] : []))
  expect(living.length).toBeGreaterThan(at(19))
  const past = living.filter(
    (tick) => felt.shown[tick]! > Math.max(observed[tick]!, floor) + 1e-12
  )
  expect(past).toEqual([])
})
