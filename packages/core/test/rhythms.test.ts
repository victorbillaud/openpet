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
  type Intent,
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

  test("breathes on reflex.breath: every breath starts fully exhaled and rises to its own depth", () => {
    const breath = bare.frames.map((at) => at["reflex.breath"]!)
    const starts = breath.flatMap((value, tick) => (value === -1 ? [tick] : []))
    expect(starts.length).toBeGreaterThan(10)
    const peaks = starts
      .slice(1)
      .map((start, i) => Math.max(...breath.slice(starts[i], start)))
    const depths = peaks.map((_, i) => {
      const { depth } = bare.states[starts[i]!]!.rhythms.breathing
      return 2 * depth - 1
    })
    peaks.forEach((peak, i) => expect(peak).toBeCloseTo(depths[i]!, 12))
    expect(new Set(peaks).size).toBe(peaks.length)
    expect(Math.max(...breath)).toBeLessThanOrEqual(1)
  })

  test("blinks on reflex.blink: 0 while open, 1 once closed", () => {
    const blink = bare.frames.map((at) => at["reflex.blink"]!)
    const closings = blink.filter(
      (value, tick) => value === 1 && blink[tick - 1] !== 1
    )
    expect(closings.length).toBeGreaterThan(9)
    expect(blink.filter((value) => value === 0).length).toBeGreaterThan(
      0.8 * minute
    )
    expect(Math.min(...blink)).toBe(0)
  })

  test("looks around on attention.x and attention.y, darts included", () => {
    bare.frames.forEach((at, tick) => {
      const { eyes } = bare.states[tick]!.rhythms.gaze
      expect([at["attention.x"], at["attention.y"]]).toEqual([eyes.x, eyes.y])
    })
    const spots = new Set(bare.frames.map((at) => at["attention.x"]))
    expect(spots.size).toBeGreaterThan(5)
  })

  test("runs the same rhythms as one that draws them", () => {
    expect(rhythmsOf(run({ behaviors: [drawing] }, minute))).toEqual(
      rhythmsOf(bare)
    )
  })
})

test("the shared lines show the rhythms alone, whatever a behavior or a clip does to the face", () => {
  const still: Behavior<null> = {
    name: "still",
    channels: {
      "face.breath": face["face.breath"],
      "face.gazeX": face["face.gazeX"],
    },
    init: () => null,
    step: (state) => ({
      state,
      values: { "face.breath": 2, "face.gazeX": 1 },
    }),
  }
  const creature: Creature = {
    behaviors: [still],
    clips: {
      squint: {
        toward: { pleasantness: 1, energy: 0 },
        keys: {
          "face.eyeOpenness": [
            [400, -0.5],
            [2000, 0],
          ],
        },
      },
    },
    intents: { do: ["squint"] },
  }
  const lines = (creature: Creature, intents: readonly Intent[]) => {
    let state = createState(creature, { seed: 1, tickHz })
    return Array.from({ length: 5 * tickHz }, (_, tick) => {
      const next = step(creature, state, {
        events: [],
        intents: tick === 30 ? intents : [],
        shown: [],
        skippedTicks: 0,
      })
      state = next.state
      return next.frame.channels
    })
  }
  const played = lines(creature, [{ verb: "do", clip: "squint" }])
  const alone = lines({ behaviors: [] }, [])
  expect(played.some((at) => at["face.eyeOpenness"]! < 1)).toBe(true)
  for (const line of [
    "attention.x",
    "attention.y",
    "reflex.blink",
    "reflex.breath",
  ]) {
    expect(played.map((at) => at[line])).toEqual(alone.map((at) => at[line]))
  }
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
