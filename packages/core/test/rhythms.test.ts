import { describe, expect, test } from "vitest"
import {
  createState,
  faceProfile,
  msToTicks,
  nextRandom,
  randomInt,
  step,
  type Behavior,
  type Creature,
  type EngineState,
  type LifecycleEvent,
} from "../src/index.ts"
import { drawing } from "./drawing.ts"

const tickHz = 60
const minute = 60 * tickHz
const { channels: face } = faceProfile

function run(
  creature: Creature,
  ticks: number,
  events: Readonly<Record<number, readonly LifecycleEvent[]>> = {}
) {
  let state = createState(creature, { seed: 1, tickHz })
  const frames: Readonly<Record<string, number>>[] = []
  const states: EngineState[] = []
  for (let tick = 0; tick < ticks; tick++) {
    const next = step(creature, state, {
      events: events[tick] ?? [],
      intents: [],
      shown: [],
      skippedTicks: 0,
    })
    frames.push(next.frame.channels)
    state = next.state
    states.push(state)
  }
  return { frames, states }
}

const rhythmsOf = ({ states }: ReturnType<typeof run>) =>
  states.map(({ rhythms }) => rhythms)

describe("a creature with no behaviors", () => {
  const bare = run({ behaviors: [] }, minute)

  test("breathes, blinks and looks around", () => {
    const rhythms = rhythmsOf(bare)
    const breaths = new Set(rhythms.map(({ breathing }) => breathing.seed))
    const blinks = rhythms.filter(
      ({ blink }, tick) =>
        tick > 0 && blink.tick < rhythms[tick - 1]!.blink.tick
    )
    const spots = new Set(
      rhythms.map(({ gaze }) => `${gaze.to.x},${gaze.to.y}`)
    )
    expect(breaths.size).toBeGreaterThan(10)
    expect(blinks.length).toBeGreaterThan(9)
    expect(spots.size).toBeGreaterThan(5)
  })

  test("gains no channel in its frames", () => {
    for (const channels of bare.frames) {
      expect(Object.keys(channels)).toEqual([
        "affect.energy",
        "affect.pleasantness",
      ])
    }
  })

  test("runs the same rhythms as one that draws them", () => {
    expect(rhythmsOf(run({ behaviors: [drawing] }, minute))).toEqual(
      rhythmsOf(bare)
    )
  })
})

test("a creature's options tune its rhythms", () => {
  const calm = run({ behaviors: [drawing] }, minute).frames
  const tuned = run(
    {
      behaviors: [drawing],
      breathing: { minDepth: 0.9 },
      blink: { minIntervalMs: 600, maxIntervalMs: 700 },
      gaze: { dartRadius: 0 },
    },
    minute
  ).frames
  const count = (frames: typeof calm, hit: (at: (typeof calm)[0]) => boolean) =>
    frames.filter(hit).length
  const shut = (at: (typeof calm)[0]) => at["body.eyeOpenness"] === 0
  const full = (at: (typeof calm)[0]) => at["body.breath"]! >= 0.9
  const spots = (frames: typeof calm) =>
    new Set(frames.map((at) => at["body.gazeX"])).size
  expect(count(tuned, shut)).toBeGreaterThan(3 * count(calm, shut))
  expect(count(tuned, full)).toBeGreaterThan(count(calm, full))
  expect(spots(tuned)).toBeLessThan(spots(calm))
})

test("the rhythms survive a JSON round trip on any tick", () => {
  const creature: Creature = {
    behaviors: [drawing],
    blink: { gazeShiftThreshold: 0.73 },
  }
  let state = createState(creature, { seed: 3, tickHz })
  let restored = state
  for (let tick = 0; tick < minute; tick++) {
    const next = step(creature, state)
    const again = step(creature, restored)
    expect(again.frame).toEqual(next.frame)
    state = next.state
    restored = JSON.parse(JSON.stringify(again.state)) as EngineState
  }
})

test("every behavior reads the same tick's rhythms, whatever its name", () => {
  const first = { ...drawing, name: "a" }
  const last: Behavior<null> = {
    name: "z",
    channels: { "body.z": face["face.gazeX"] },
    init: () => null,
    step: (state, { gaze }) => ({ state, values: { "body.z": gaze.x } }),
  }
  const { frames } = run({ behaviors: [last, first] }, 10 * tickHz)
  for (const at of frames) expect(at["body.z"]).toBe(at["body.gazeX"])
})

test("every behavior reads the same frozen gaze, so none can move it for another", () => {
  const gazes: object[] = []
  const reader = (name: string): Behavior<null> => ({
    name,
    channels: {},
    init: () => null,
    step(state, { gaze }) {
      gazes.push(gaze)
      return { state, values: {} }
    },
  })
  run({ behaviors: [reader("a"), reader("z")] }, 1)
  expect(gazes).toHaveLength(2)
  expect(gazes[0]).toBe(gazes[1])
  expect(Object.isFrozen(gazes[0])).toBe(true)
})

/** Runs on a clock of its own: every `period` ticks, from its own seed. */
function replacement(
  name: "breathing" | "blink" | "gaze",
  channel: keyof typeof face,
  base?: true
): Behavior<{ seed: number; left: number; value: number }> {
  return {
    name,
    channels: { [channel]: face[channel]! },
    ...(base && { base }),
    init: (seed) => ({ seed, left: 1, value: 0 }),
    step(state) {
      if (state.left > 1) {
        const { value } = state
        return {
          state: { ...state, left: state.left - 1 },
          values: { [channel]: value },
        }
      }
      const wait = randomInt(state.seed, 7, 11)
      const { value, seed } = nextRandom(wait.seed)
      return {
        state: { seed, left: wait.value, value },
        values: { [channel]: value },
      }
    },
  }
}

describe.each([
  ["breathing", "face.breath", true],
  ["blink", "face.eyeOpenness", true],
  ["gaze", "face.gazeX", undefined],
] as const)("a replacement for %s", (name, channel, base) => {
  const own = replacement(name, channel, base)
  const replaced = run({ behaviors: [own, drawing] }, minute)

  test("draws on its own clock", () => {
    const values = replaced.frames.map((at) => at[channel]!)
    const changes = values.flatMap((value, tick) =>
      tick > 0 && value !== values[tick - 1] ? [tick] : []
    )
    expect(changes.length).toBeGreaterThan(minute / 11 - 1)
    changes.slice(1).forEach((tick, i) => {
      const wait = tick - changes[i]!
      expect(wait).toBeGreaterThanOrEqual(7)
      expect(wait).toBeLessThanOrEqual(11)
    })
  })

  test("leaves the engine's rhythms as they were", () => {
    expect(rhythmsOf(replaced)).toEqual(
      rhythmsOf(run({ behaviors: [] }, minute))
    )
  })
})

test("a claim on the gaze stops its drawing, never the gaze: the eyes rejoin it on the release", () => {
  const eyes: Behavior<null> = {
    name: "gaze",
    channels: { "face.gazeX": face["face.gazeX"] },
    init: () => null,
    step: (state, { gaze }) => ({ state, values: { "face.gazeX": gaze.x } }),
  }
  const length = msToTicks(8000, tickHz)
  /** Asks until it holds the eyes once. */
  const holder: Behavior<boolean> = {
    name: "holder",
    channels: { "face.gazeX": face["face.gazeX"] },
    claims: ["face.gazeX"],
    init: () => false,
    step: (held, { holding }) => ({
      state: held || holding,
      values: { "face.gazeX": 0 },
      ...(!held && !holding && { claim: length }),
    }),
  }
  const gaze = { dartRadius: 0 }
  // A claim needs the eyes straight ahead, where an approval brings them.
  const events: Record<number, readonly LifecycleEvent[]> = {
    0: [{ type: "approval.requested", id: "a" }],
    300: [{ type: "approval.granted", id: "a" }],
  }
  const { frames, states } = run(
    { behaviors: [holder, eyes], gaze },
    2 * minute,
    events
  )
  const from = states.findIndex(({ claims }) => Object.hasOwn(claims, "holder"))
  expect(from).toBeGreaterThan(-1)
  const until = states.findIndex(
    ({ claims }, tick) => tick > from && !Object.hasOwn(claims, "holder")
  )
  const during = frames.slice(from + 1, until + 1)
  expect(during.length).toBe(length)
  expect(during.every((at) => at["face.gazeX"] === 0)).toBe(true)
  const moved = new Set(
    states.slice(from, until).map(({ rhythms }) => rhythms.gaze.eyes.x)
  )
  expect(moved.size).toBeGreaterThan(10)
  frames.slice(until + 1).forEach((at, i) => {
    expect(at["face.gazeX"]).toBe(states[until + 1 + i]!.rhythms.gaze.eyes.x)
  })
  expect(rhythmsOf({ frames, states })).toEqual(
    rhythmsOf(run({ behaviors: [], gaze }, 2 * minute, events))
  )
})
