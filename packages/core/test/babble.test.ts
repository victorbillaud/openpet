import type {
  Frame,
  SyllableEvent,
  SyllableRole,
  TimedEvent,
} from "@openpet/contract"
import { describe, expect, test } from "vitest"
import {
  babbleDefaults,
  createState,
  faceProfile,
  msToTicks,
  nextRandom,
  planningHorizonMs,
  step,
  type Babble,
  type Behavior,
  type Clip,
  type Creature,
  type EngineState,
  type Intent,
  type LifecycleEvent,
  type ShownText,
} from "../src/index.ts"

const tickHz = 60
const ticks = (ms: number) => msToTicks(ms, tickHz)
const horizon = ticks(planningHorizonMs)
const cap = ticks(babbleDefaults.capMs)
const pause = ticks(babbleDefaults.pauseMs)
const longest = ticks(babbleDefaults.accentedMs[1])
const timeOf = (lived: number) => (lived * 1000) / tickHz

const sessionStart: LifecycleEvent = { type: "session.start" }
const turnStarted: LifecycleEvent = { type: "turn.started", id: "turn" }
const show = (units: number): ShownText => ({ units, ended: false })
const end = (units = 0): ShownText => ({ units, ended: true })

const babbler: Creature = { behaviors: [], babble: true }
/** Its energy sits `lift` above the baseline from about 50 ticks after a turn starts. */
const lively = (lift: number): Creature => ({
  behaviors: [],
  babble: true,
  appraisal: {
    "turn.started": { energy: lift, recoveryMs: 0, holdsUntil: ["turn.ended"] },
  },
})
const settled = 60
/** Shown characters earn voice time at this rate. */
const perSecond = 55

interface Tick {
  readonly events?: readonly LifecycleEvent[]
  readonly intents?: readonly Intent[]
  readonly shown?: readonly ShownText[]
  readonly skippedTicks?: number
  readonly interrupted?: true
}

interface Published<E extends TimedEvent = TimedEvent> {
  readonly tick: number
  /** The lived tick that published it. */
  readonly lived: number
  readonly event: E
}

/** `states[t]` is the state before tick `t`. */
function run(
  creature: Creature,
  total: number,
  log: Readonly<Record<number, Tick>> = {},
  seed = 1,
  hz = tickHz
) {
  let state = createState(creature, { seed, tickHz: hz })
  const states: EngineState[] = [state]
  const published: Published[] = []
  const frames: Frame[] = []
  const lived: number[] = []
  const lists: (readonly TimedEvent[])[] = []
  for (let tick = 0; tick < total; tick++) {
    const {
      events = [],
      intents = [],
      shown = [],
      skippedTicks = 0,
      interrupted,
    } = log[tick] ?? {}
    const now = state.lived + skippedTicks
    const next = step(creature, state, {
      events,
      intents,
      shown,
      skippedTicks,
      ...(interrupted ? { interrupted } : {}),
    })
    for (const event of next.events) {
      published.push({ tick, lived: now, event })
    }
    lists.push(next.events)
    frames.push(next.frame)
    lived.push(now)
    state = next.state
    states.push(state)
  }
  return { published, states, frames, lived, lists }
}

const syllablesIn = (published: readonly Published[]) =>
  published.filter(
    (p): p is Published<SyllableEvent> => p.event.kind === "syllable"
  )
const cancelsIn = (published: readonly Published[]) =>
  published.flatMap(({ tick, event }) =>
    event.kind === "cancel" ? [{ tick, target: event.payload.target }] : []
  )
const onsetOf = ({ lived }: Published) => lived + horizon
const lengthOf = ({ event }: Published<SyllableEvent>) =>
  Math.round((event.payload.lengthMs * tickHz) / 1000)
const endOf = (syllable: Published<SyllableEvent>) =>
  onsetOf(syllable) + lengthOf(syllable)
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)

/** A text of `units` code units shown at 55 a second from `from`, ended `endAfter` ticks after its last. */
function streamed(
  units: number,
  from: number,
  endAfter: number
): Record<number, Tick> {
  const log: Record<number, number> = {}
  for (let k = 1; k <= units; k++) {
    const tick = from + Math.ceil((k * tickHz) / perSecond)
    log[tick] = (log[tick] ?? 0) + 1
  }
  const last = Math.max(...Object.keys(log).map(Number))
  return {
    ...Object.fromEntries(
      Object.entries(log).map(([tick, n]) => [tick, { shown: [show(n)] }])
    ),
    [last + endAfter]: { shown: [end()] },
  }
}

/** Texts cut by session.start and by skipped gaps, once by both on one tick. */
const script: Record<number, Tick> = {
  0: { shown: [show(200)] },
  90: { events: [sessionStart], shown: [show(200)] },
  130: { skippedTicks: 5 },
  140: { shown: [end()] },
  380: { events: [sessionStart], shown: [show(100)] },
  400: { events: [sessionStart], shown: [show(30)] },
  410: { shown: [end(5)] },
  700: { events: [sessionStart], shown: [show(300)] },
  720: { events: [sessionStart], skippedTicks: 3, shown: [show(10)] },
  760: { shown: [end()] },
}

describe("babble's events", () => {
  test("are the same, with the same ids in the same order, on every run", () => {
    const { published } = run(babbler, 900, script)
    expect(run(babbler, 900, script).published).toEqual(published)
    expect(syllablesIn(published).length).toBeGreaterThan(10)
  })

  test("never reuse an id: the counter runs on across session.start and a skipped gap", () => {
    const { published } = run(babbler, 900, script)
    expect(cancelsIn(published).map(({ tick }) => tick)).toEqual(
      expect.arrayContaining([90, 130, 400, 720])
    )
    expect(published.map(({ event }) => event.id)).toEqual(
      published.map((_, i) => `babble:${i}`)
    )
  })

  test("come in a frozen list of frozen events", () => {
    const { lists } = run(babbler, 900, script)
    for (const events of lists) {
      expect(Object.isFrozen(events)).toBe(true)
      for (const event of events) {
        expect(Object.isFrozen(event)).toBe(true)
        expect(Object.isFrozen(event.payload)).toBe(true)
      }
    }
  })

  test("time each syllable at exactly the frame time of the lived tick a planning horizon after the tick that published it", () => {
    const { published, frames, lived } = run(babbler, 900, script)
    let matched = 0
    for (const syllable of syllablesIn(published)) {
      expect(syllable.event.timeMs).toBe(timeOf(onsetOf(syllable)))
      const at = lived.indexOf(onsetOf(syllable))
      if (at === -1) continue
      expect(syllable.event.timeMs).toBe(frames[at]!.timeMs)
      matched++
    }
    expect(matched).toBeGreaterThan(10)
  })
})

describe("a text", () => {
  test.each([
    ["small", 10],
    ["at the cap", 110],
    ["far past the cap", 1000],
  ])(
    "%s gives one opening paced at 55 characters a second, up to the cap, then a closing figure of a passing and an ending syllable",
    (_, units) => {
      const log = streamed(units, 0, 2 * cap)
      const endTick = Math.max(...Object.keys(log).map(Number))
      const { published } = run(babbler, endTick + 3 * cap, log)
      expect(cancelsIn(published)).toEqual([])
      const syllables = syllablesIn(published)
      const opening = syllables.filter(({ tick }) => tick < endTick)
      const closing = syllables.filter(({ tick }) => tick >= endTick)
      const budget = Math.min(Math.floor((units * tickHz) / perSecond), cap)
      const spent = sum(opening.map(lengthOf))
      expect(spent).toBeLessThanOrEqual(budget)
      expect(spent).toBeGreaterThan(budget - longest)
      for (const { event } of opening) {
        expect(["passing", "emphasized"]).toContain(event.payload.role)
      }
      expect(closing.map(({ event }) => event.payload.role)).toEqual([
        "passing",
        "ending",
      ])
      const [passing, ending] = closing
      expect(passing!.tick).toBe(endTick)
      expect(onsetOf(ending!)).toBe(endOf(passing!))
    }
  )

  test("streamed at 55 characters a second publishes each opening syllable on the first tick its voice time is earned and its previous syllable ends", () => {
    const log = streamed(60, 0, 2 * cap)
    const endTick = Math.max(...Object.keys(log).map(Number))
    const shownBy = (tick: number) =>
      sum(
        Object.entries(log).flatMap(([at, { shown = [] }]) =>
          Number(at) <= tick ? shown.map(({ units }) => units) : []
        )
      )
    const earnedBy = (tick: number) =>
      Math.floor((shownBy(tick) * tickHz) / perSecond)
    const { published } = run(babbler, endTick + 3 * cap, log)
    const opening = syllablesIn(published).filter(({ tick }) => tick < endTick)
    expect(opening.length).toBeGreaterThan(2)
    let spent = 0
    let free = 0
    for (const syllable of opening) {
      spent += lengthOf(syllable)
      let expected = Math.max(0, free - horizon)
      while (earnedBy(expected) < spent) expected++
      expect(syllable.tick).toBe(expected)
      free = endOf(syllable)
    }
  })

  test("that ends while its opening sounds starts its closing figure when the opening's last syllable ends", () => {
    const { published } = run(babbler, 100, {
      0: { shown: [show(500)] },
      5: { shown: [end()] },
    })
    const [opening, passing, ending] = syllablesIn(published)
    expect(opening!.tick).toBe(0)
    expect(endOf(opening!)).toBeGreaterThan(5 + horizon)
    expect(passing!.event.payload.role).toBe("passing")
    expect(onsetOf(passing!)).toBe(endOf(opening!))
    expect(onsetOf(ending!)).toBe(endOf(passing!))
  })

  test("shown all at once gives no burst: one syllable after the other, each of its drawn length, up to the cap", () => {
    const { published } = run(babbler, 400, {
      0: { shown: [show(500)] },
      300: { shown: [end()] },
    })
    const opening = syllablesIn(published).filter(({ tick }) => tick < 300)
    expect(onsetOf(opening[0]!)).toBe(horizon)
    opening.slice(1).forEach((syllable, i) => {
      expect(onsetOf(syllable)).toBe(endOf(opening[i]!))
    })
    for (const syllable of opening) {
      const { lengthMs, role } = syllable.event.payload
      expect(lengthMs).toBe(timeOf(lengthOf(syllable)))
      const [shortest, longestMs] =
        role === "passing"
          ? babbleDefaults.passingMs
          : babbleDefaults.accentedMs
      expect(lengthOf(syllable)).toBeGreaterThanOrEqual(ticks(shortest))
      expect(lengthOf(syllable)).toBeLessThanOrEqual(ticks(longestMs))
    }
    const spent = sum(opening.map(lengthOf))
    expect(spent).toBeLessThanOrEqual(cap)
    expect(spent).toBeGreaterThan(cap - longest)
  })

  test("whose first show and end arrive in one tick plans no opening, only its closing figure", () => {
    const { published } = run(babbler, 100, { 0: { shown: [end(50)] } })
    expect(
      syllablesIn(published).map(({ tick, event }) => [
        tick,
        event.payload.role,
      ])
    ).toEqual([
      [0, "passing"],
      [expect.any(Number), "ending"],
    ])
  })
})

describe("silence", () => {
  const seeds = Array.from({ length: 2000 }, (_, seed) => seed)
  /** The first text at tick 0, then a second once the pause is over. */
  const second = (lift: number, then: Tick, seed: number) => {
    const { published, states } = run(
      lively(lift),
      settled + 3,
      {
        0: { events: [turnStarted], shown: [end(1)] },
        [settled]: { skippedTicks: 600 },
        [settled + 1]: then,
      },
      seed
    )
    return {
      first: published.some(({ tick }) => tick === 0),
      second: published.some(({ tick }) => tick > settled),
      states,
    }
  }

  test.each([
    [-0.15, 0.95],
    [0, 0.95],
    [0.15, 0.725],
    [0.3, 0.5],
    [0.5, 0.5],
  ])(
    "keeps a second text silent at %d above the baseline energy %d of the time",
    (lift, share) => {
      const silent = seeds.filter(
        (seed) => !second(lift, { shown: [end(1)] }, seed).second
      ).length
      expect(silent / seeds.length).toBeCloseTo(share, 1)
      expect(Math.abs(silent / seeds.length - share)).toBeLessThan(0.03)
    },
    30_000
  )

  test("lets the first text of a session speak at every seed, also after a session.start", () => {
    for (const seed of seeds.slice(0, 500)) {
      const { first, second: again } = second(
        0,
        { events: [sessionStart], shown: [end(1)] },
        seed
      )
      expect(first, `seed ${seed}`).toBe(true)
      expect(again, `seed ${seed}`).toBe(true)
    }
  })

  test("rolls once per text: showing more of it never rolls again", () => {
    const lift = 0.15
    const pieces: Tick[] = Array.from({ length: 20 }, () => ({
      shown: [show(1)],
    }))
    let silentOnes = 0
    for (const seed of seeds.slice(0, 300)) {
      const atOnce = run(
        lively(lift),
        settled + 25,
        {
          0: { events: [turnStarted], shown: [end(1)] },
          [settled]: { skippedTicks: 600 },
          [settled + 1]: { shown: [show(20)] },
          [settled + 21]: { shown: [end()] },
        },
        seed
      )
      const inPieces = run(
        lively(lift),
        settled + 25,
        {
          0: { events: [turnStarted], shown: [end(1)] },
          [settled]: { skippedTicks: 600 },
          ...Object.fromEntries(pieces.map((t, i) => [settled + 1 + i, t])),
          [settled + 21]: { shown: [end()] },
        },
        seed
      )
      const spoke = (r: typeof atOnce) =>
        r.published.some(({ tick }) => tick > settled)
      expect(spoke(inPieces), `seed ${seed}`).toBe(spoke(atOnce))
      if (spoke(inPieces)) continue
      silentOnes++
      const seedsAfter = inPieces.states
        .slice(settled + 2, settled + 23)
        .map(({ babble }) => babble.seed)
      expect(new Set(seedsAfter).size, `seed ${seed}`).toBe(1)
    }
    expect(silentOnes).toBeGreaterThan(100)
  })
})

describe("the pause", () => {
  const first = run(babbler, 400, { 0: { shown: [end(1)] } })
  const expiry = endOf(syllablesIn(first.published).at(-1)!) + pause
  const second = (at: number) =>
    run(babbler, expiry + 100, {
      0: { shown: [end(1)] },
      [at]: { shown: [show(50)] },
      [at + 30]: { shown: [end()] },
    })

  test("holds back a text up to the tick before its expiry, counted from the end of the last syllable, and that text rolls nothing", () => {
    const held = second(expiry - 1)
    expect(held.states[expiry - 1]!.memory).toContainEqual({
      key: { kind: "spoke" },
      until: expiry,
    })
    expect(held.states[expiry]!.babble.seed).toBe(
      held.states[expiry - 1]!.babble.seed
    )
    expect(held.published.filter(({ tick }) => tick >= expiry - 1)).toEqual([])
  })

  test("is over on its expiry tick: a text then rolls", () => {
    const rolled = second(expiry)
    expect(rolled.states[expiry + 1]!.babble.seed).not.toBe(
      rolled.states[expiry]!.babble.seed
    )
  })
})

describe("the pause after a wake tick", () => {
  const seeds = Array.from({ length: 10 }, (_, seed) => seed)
  const top = lively(babbleDefaults.energySpan)
  const cutAt = 60
  const gap = 130
  /** A text from tick 0 that a wake tick cuts and ends, then a new text shown on lived tick `at`. */
  const cutThen = (seed: number, at?: number) =>
    run(
      top,
      400,
      {
        0: { events: [turnStarted], shown: [show(300)] },
        [cutAt]: { skippedTicks: gap, shown: [end()] },
        ...(at === undefined
          ? {}
          : {
              [at - gap]: { shown: [show(50)] },
              [at - gap + 30]: { shown: [end()] },
            }),
      },
      seed
    )
  /** The lived ticks the pause of the last syllable the wake tick left, and of the last it cancelled, run out on. */
  const expiriesAt = (seed: number) => {
    const { published } = cutThen(seed)
    const cancelled = new Set(cancelsIn(published).map(({ target }) => target))
    const syllables = syllablesIn(published)
    const left = syllables.filter(({ event }) => !cancelled.has(event.id))
    expect(cancelled.size).toBeGreaterThan(0)
    expect(left.length).toBeGreaterThan(0)
    return {
      left: endOf(left.at(-1)!) + pause,
      cancelled: endOf(syllables.at(-1)!) + pause,
    }
  }

  test("counts from the last syllable it left: a new text rolls on that pause's expiry, before the cancelled syllable's, and speaks at some seeds", () => {
    let spoke = 0
    for (const seed of seeds) {
      const expiry = expiriesAt(seed)
      expect(expiry.left).toBeGreaterThan(cutAt + gap)
      expect(expiry.cancelled).toBeGreaterThan(expiry.left)
      const tick = expiry.left - gap
      const { published, states } = cutThen(seed, expiry.left)
      expect(states[tick + 1]!.babble.seed, `seed ${seed}`).not.toBe(
        states[tick]!.babble.seed
      )
      if (syllablesIn(published).some((s) => s.tick === tick)) spoke++
    }
    expect(spoke).toBeGreaterThan(0)
  })

  test("counts from the last syllable not cancelled when a short gap cancels one between two others, then the last one too", () => {
    const busy = { 0: { shown: [show(300)] } }
    const plain = syllablesIn(run(babbler, 100, busy).published)
    const k = plain.findIndex(
      (syllable, i) => i > 0 && plain[i + 1]!.tick < onsetOf(syllable)
    )
    const [before, middle, last] = plain.slice(k - 1, k + 2)
    const at = onsetOf(middle!)
    const { published, states } = run(babbler, at + 3, {
      ...busy,
      [at]: { skippedTicks: 4 },
      [at + 1]: { skippedTicks: 20 },
    })
    expect(cancelsIn(published)).toEqual([
      { tick: at, target: middle!.event.id },
      { tick: at + 1, target: last!.event.id },
    ])
    const spokeBy = (tick: number) =>
      states[tick + 1]!.memory.filter(({ key }) => key.kind === "spoke")
    expect(spokeBy(at)).toEqual([
      { key: { kind: "spoke" }, until: endOf(last!) + pause },
    ])
    expect(spokeBy(at + 1)).toEqual([
      { key: { kind: "spoke" }, until: endOf(before!) + pause },
    ])
  })

  test("leaves out a pause that ran out inside the gap: a new text shown on the wake tick rolls", () => {
    for (const seed of seeds) {
      const { states } = run(
        top,
        cutAt + 2,
        {
          0: { events: [turnStarted], shown: [show(300)] },
          [cutAt]: { skippedTicks: 600, shown: [end(), show(50)] },
        },
        seed
      )
      expect(states[cutAt + 1]!.babble.seed, `seed ${seed}`).not.toBe(
        states[cutAt]!.babble.seed
      )
    }
  })

  test("still holds back a new text on the tick before", () => {
    for (const seed of seeds) {
      const expiry = expiriesAt(seed)
      const tick = expiry.left - 1 - gap
      const { published, states } = cutThen(seed, expiry.left - 1)
      expect(states[tick + 1]!.babble.seed, `seed ${seed}`).toBe(
        states[tick]!.babble.seed
      )
      expect(published.filter((p) => p.tick >= tick)).toEqual([])
    }
  })
})

describe("pitch", () => {
  const seeds = Array.from({ length: 200 }, (_, seed) => seed)
  const pitched = ({ event }: Published<SyllableEvent>) => ({
    role: event.payload.role,
    pitchStep: event.payload.pitchStep,
  })
  /** The syllables no cancel named, in the order they were published. */
  const played = (published: readonly Published[]) => {
    const cancelled = new Set(cancelsIn(published).map(({ target }) => target))
    return syllablesIn(published).filter(
      ({ event }) => !cancelled.has(event.id)
    )
  }
  const stepsOf = {
    passing: babbleDefaults.passingSteps,
    emphasized: babbleDefaults.emphasizedSteps,
    ending: babbleDefaults.endingSteps,
  }
  /** A text shown at once that ends while its opening sounds, so its closing figure follows back to back. */
  const burst = { 0: { shown: [show(300)] }, 60: { shown: [end()] } }

  test("every role has at least two pitch steps, so one is always left", () => {
    for (const [low, high] of Object.values(stepsOf)) {
      expect(high - low).toBeGreaterThanOrEqual(1)
    }
  })

  test("never repeats the role and pitch step of the syllable before it, within an opening or from an opening to its closing figure", () => {
    let across = 0
    for (const seed of seeds) {
      const syllables = syllablesIn(run(babbler, 300, burst, seed).published)
      syllables.slice(1).forEach((syllable, i) => {
        expect(pitched(syllable), `seed ${seed}`).not.toEqual(
          pitched(syllables[i]!)
        )
      })
      const closing = syllables.at(-2)!
      const last = syllables.at(-3)!
      expect(onsetOf(closing)).toBe(endOf(last))
      if (closing.event.payload.role === last.event.payload.role) across++
    }
    expect(across).toBeGreaterThan(seeds.length / 2)
  })

  test("draws every other step of the role after each of its steps, each about as often, and every step after another role", () => {
    const after = new Map<string, Map<number, number>>()
    for (const seed of seeds) {
      const syllables = syllablesIn(run(babbler, 300, burst, seed).published)
      syllables.slice(1).forEach((syllable, i) => {
        const before = pitched(syllables[i]!)
        const { role, pitchStep } = pitched(syllable)
        const key =
          before.role === role ? `${role} ${before.pitchStep}` : `${role} new`
        const counts = after.get(key) ?? new Map<number, number>()
        after.set(key, counts.set(pitchStep, (counts.get(pitchStep) ?? 0) + 1))
      })
    }
    const sorted = (key: string) =>
      [...after.get(key)!.keys()].sort((a, b) => a - b)
    for (const role of ["passing", "emphasized"] as const) {
      const [low, high] = stepsOf[role]
      const steps = Array.from({ length: high - low + 1 }, (_, i) => low + i)
      expect(sorted(`${role} new`)).toEqual(steps)
      for (const step of steps) {
        expect(sorted(`${role} ${step}`), `${role} after ${step}`).toEqual(
          steps.filter((other) => other !== step)
        )
      }
    }
    for (const step of [-2, -1, 0, 1, 2]) {
      const counts = [...after.get(`passing ${step}`)!.values()]
      const total = sum(counts)
      expect(total).toBeGreaterThan(150)
      for (const count of counts) {
        expect(count / total, `passing after ${step}`).toBeGreaterThan(0.15)
        expect(count / total, `passing after ${step}`).toBeLessThan(0.35)
      }
    }
  })

  test("draws an ending against the passing syllable before it, so it may repeat the ending of the closing figure before", () => {
    const top = lively(babbleDefaults.energySpan)
    let spoke = 0
    let repeats = 0
    for (const seed of seeds) {
      const { published } = run(
        top,
        450,
        {
          0: { events: [turnStarted], shown: [show(300)] },
          60: { shown: [end()] },
          400: { shown: [end(5)] },
        },
        seed
      )
      const endings = syllablesIn(published).filter(
        ({ event }) => event.payload.role === "ending"
      )
      if (endings.length < 2) continue
      spoke++
      const [first, second] = endings.map(pitched)
      if (first!.pitchStep === second!.pitchStep) repeats++
    }
    expect(spoke).toBeGreaterThan(50)
    expect(repeats).toBeGreaterThan(spoke / 6)
    expect(repeats).toBeLessThan(spoke / 2)
  })

  test("spends three draws a syllable, whatever the syllable before it", () => {
    for (const seed of seeds.slice(0, 20)) {
      const { published, states } = run(
        babbler,
        50,
        { 0: { shown: [show(300)] } },
        seed
      )
      const drawn = syllablesIn(published).length + 1
      let expected = states[0]!.babble.seed
      for (let draw = 0; draw < 3 * drawn; draw++) {
        expected = nextRandom(expected).seed
      }
      expect(states[50]!.babble.seed, `seed ${seed}`).toBe(expected)
    }
  })

  test("after a wake tick cancels a text's last syllables, the next syllable never repeats the last one left, and repeats a cancelled one at some seeds", () => {
    const top = lively(babbleDefaults.energySpan)
    let spoke = 0
    let repeatsCancelled = 0
    for (const seed of seeds) {
      const { published } = run(
        top,
        400,
        {
          0: { events: [turnStarted], shown: [show(300)] },
          60: { skippedTicks: 130, shown: [end()] },
          200: { shown: [show(50)] },
        },
        seed
      )
      const cancelled = cancelsIn(published)
      expect(cancelled.length).toBeGreaterThan(0)
      const before = played(published).filter(({ tick }) => tick < 60)
      const [next] = syllablesIn(published).filter(({ tick }) => tick >= 200)
      if (!next) continue
      spoke++
      expect(pitched(next), `seed ${seed}`).not.toEqual(pitched(before.at(-1)!))
      const dropped = syllablesIn(published).find(
        ({ event }) => event.id === cancelled.at(-1)!.target
      )!
      if (
        pitched(next).role === pitched(dropped).role &&
        pitched(next).pitchStep === pitched(dropped).pitchStep
      ) {
        repeatsCancelled++
      }
    }
    expect(spoke).toBeGreaterThan(50)
    expect(repeatsCancelled).toBeGreaterThan(0)
  })

  test("across a session.start, the new session's first syllable never repeats the syllable still sounding", () => {
    const at = 40
    let sounding = 0
    for (const seed of seeds) {
      const { published } = run(
        babbler,
        at + 40,
        {
          0: { shown: [show(300)] },
          [at]: { events: [sessionStart], shown: [show(50)] },
        },
        seed
      )
      const left = played(published).filter(({ tick }) => tick < at)
      const last = left.at(-1)!
      const [next] = syllablesIn(published).filter(({ tick }) => tick >= at)
      expect(pitched(next!), `seed ${seed}`).not.toEqual(pitched(last))
      if (endOf(last) > at && next!.event.payload.role === pitched(last).role) {
        sounding++
      }
    }
    expect(sounding).toBeGreaterThan(20)
  })

  test("a short gap that cancels a syllable between two others, then a second that cancels the last, leaves the syllable before the first cut", () => {
    const busy = { 0: { shown: [show(300)] } }
    const plain = syllablesIn(run(babbler, 100, busy).published)
    const k = plain.findIndex(
      (syllable, i) => i > 0 && plain[i + 1]!.tick < onsetOf(syllable)
    )
    const [before, middle, last] = plain.slice(k - 1, k + 2)
    const at = onsetOf(middle!)
    const { states } = run(babbler, at + 2, {
      ...busy,
      [at]: { skippedTicks: 4 },
      [at + 1]: { skippedTicks: 20 },
    })
    expect(states[at + 1]!.babble.last).toEqual(pitched(last!))
    expect(states[at + 2]!.babble.last).toEqual(pitched(before!))
  })
})

const squint: Clip = {
  toward: { pleasantness: -1, energy: 0 },
  keys: {
    "face.eyeOpenness": [
      [100, -0.3],
      [1000, 0],
    ],
  },
}
const gape: Clip = {
  toward: { pleasantness: 1, energy: 0 },
  keys: {
    "face.mouthOpenness": [
      [100, 0.3],
      [1000, 0],
    ],
  },
}

describe("babble and selection", () => {
  const creature: Creature = {
    behaviors: [],
    babble: true,
    moments: {
      oops: {
        on: "tool.failed",
        counts: "tool.failed",
        atLeast: 1,
        cooldownMs: 0,
      },
    },
    clips: { squint },
    pools: { oops: { reactions: ["squint"] } },
    intents: { do: ["squint"] },
  }
  const failed: LifecycleEvent = { type: "tool.failed", id: "a" }

  test("a reaction's pause doesn't silence a text", () => {
    const { published, states } = run(creature, 3, {
      0: { events: [failed] },
      1: { shown: [show(50)] },
    })
    expect(states[1]!.memory.some(({ key }) => key.kind === "reaction")).toBe(
      true
    )
    expect(syllablesIn(published).map(({ tick }) => tick)).toEqual([1])
  })

  test.each<[string, Tick]>([
    ["a reaction", { events: [failed] }],
    ["a do", { intents: [{ verb: "do", clip: "squint" }] }],
  ])("the pause after a syllable doesn't stop %s", (_, then) => {
    const { states } = run(creature, 32, {
      0: { shown: [show(50)] },
      30: then,
    })
    expect(states[30]!.memory.some(({ key }) => key.kind === "spoke")).toBe(
      true
    )
    expect(states[31]!.player.play).toMatchObject({ clip: "squint", tick: 0 })
  })
})

/** Asks for the mouth at its tick `at`, for `length` ticks. */
const claimer = (at: number, length: number): Behavior<number> => ({
  name: "claimer",
  channels: {
    "face.mouthOpenness": faceProfile.channels["face.mouthOpenness"]!,
  },
  claims: ["face.mouthOpenness"],
  init: () => 0,
  step: (tick) => ({
    state: tick + 1,
    values: { "face.mouthOpenness": 0 },
    ...(tick === at ? { claim: length } : {}),
  }),
})

describe("the mouth", () => {
  test("held by a claim blocks a text's opening and its closing figure", () => {
    const { published } = run(
      { behaviors: [claimer(5, 300)], babble: true },
      200,
      {
        10: { shown: [show(50)] },
        60: { shown: [end()] },
      }
    )
    expect(published).toEqual([])
  })

  test("written by a clip cued on the same tick blocks a text's opening and its closing figure", () => {
    const creature: Creature = {
      behaviors: [],
      babble: true,
      clips: { gape },
      intents: { do: ["gape"] },
    }
    const { published, states } = run(creature, 200, {
      10: { intents: [{ verb: "do", clip: "gape" }], shown: [show(50)] },
      20: { shown: [end()] },
    })
    expect(states[11]!.player.play?.clip).toBe("gape")
    expect(published.map(({ event }) => event.kind)).toEqual(["clip"])
  })

  test("taken between an opening and its closing figure blocks the closing figure only", () => {
    const { published } = run(
      { behaviors: [claimer(30, 300)], babble: true },
      200,
      {
        0: { shown: [show(50)] },
        40: { shown: [end()] },
      }
    )
    const ticksOf = syllablesIn(published).map(({ tick }) => tick)
    expect(ticksOf.some((tick) => tick >= 30)).toBe(true)
    expect(ticksOf.every((tick) => tick < 40)).toBe(true)
  })

  test("holding back a session's first text costs no roll, and the next text is still the first", () => {
    for (let seed = 0; seed < 100; seed++) {
      const { published, states } = run(
        { behaviors: [claimer(0, 30)], babble: true },
        102,
        {
          5: { shown: [show(50)] },
          10: { shown: [end()] },
          100: { shown: [show(50)] },
        },
        seed
      )
      expect(states[6]!.babble.seed).toBe(states[0]!.babble.seed)
      expect(
        syllablesIn(published).map(({ tick }) => tick),
        `seed ${seed}`
      ).toEqual([100])
    }
  })
})

describe("a hard cut", () => {
  const busy = { 0: { shown: [show(300)] } }
  /** The syllables published before `tick` and not cancelled. */
  const plannedBefore = (published: readonly Published[], tick: number) => {
    const cancelled = new Set(
      cancelsIn(published)
        .filter((cancel) => cancel.tick < tick)
        .map(({ target }) => target)
    )
    return syllablesIn(published).filter(
      (syllable) => syllable.tick < tick && !cancelled.has(syllable.event.id)
    )
  }

  test("session.start cancels exactly the syllables timed at its tick or later, before the new text's opening", () => {
    const at = 40
    const { published } = run(babbler, 200, {
      ...busy,
      [at]: { events: [sessionStart], shown: [show(50)] },
    })
    const planned = plannedBefore(published, at)
    const later = planned.filter((syllable) => onsetOf(syllable) >= at)
    const sounding = planned.filter(
      (syllable) => onsetOf(syllable) < at && endOf(syllable) > at
    )
    expect(later.length).toBeGreaterThan(0)
    expect(sounding.length).toBeGreaterThan(0)
    const events = published.filter(({ tick }) => tick === at)
    expect(events.map(({ event }) => event)).toEqual([
      ...later.map(({ event }) => ({
        kind: "cancel",
        id: expect.any(String),
        timeMs: timeOf(at),
        payload: { target: event.id },
      })),
      expect.objectContaining({
        kind: "syllable",
        timeMs: timeOf(at + horizon),
      }),
    ])
  })

  test.each<[string, ShownText]>([
    ["an opening", show(300)],
    ["a closing figure with no opening", end(5)],
  ])(
    "%s after a session.start starts when the syllable still sounding ends, never before",
    (_, text) => {
      let waited = 0
      for (let seed = 0; seed < 50; seed++) {
        const plain = syllablesIn(run(babbler, 100, busy, seed).published)
        const long = plain.find((syllable) => lengthOf(syllable) > horizon + 1)
        if (!long) continue
        const at = onsetOf(long) + 1
        const { published } = run(
          babbler,
          at + 40,
          { ...busy, [at]: { events: [sessionStart], shown: [text] } },
          seed
        )
        expect(cancelsIn(published).map(({ target }) => target)).not.toContain(
          long.event.id
        )
        const [next] = syllablesIn(published).filter(({ tick }) => tick >= at)
        expect(onsetOf(next!), `seed ${seed}`).toBe(endOf(long))
        waited = Math.max(waited, endOf(long) - (at + horizon))
      }
      expect(waited).toBe(longest - horizon - 1)
    }
  )

  test("session.start cancels a syllable timed on its own tick", () => {
    const timed = syllablesIn(run(babbler, 60, busy).published)[1]!
    const at = onsetOf(timed)
    const { published } = run(babbler, at + 1, {
      ...busy,
      [at]: { events: [sessionStart] },
    })
    expect(cancelsIn(published)).toContainEqual({
      tick: at,
      target: timed.event.id,
    })
  })

  // The runtime skips only a gap longer than any syllable, so every syllable
  // timed inside one is over by the wake tick, and still cancelled.
  test.each([16, 130])(
    "a wake tick after %i skipped ticks cancels exactly the syllables timed inside the gap, and the text stays silent to its end",
    (gap) => {
      const at = 40
      const { published } = run(babbler, 300, {
        ...busy,
        [at]: { skippedTicks: gap },
        [at + 20]: { shown: [show(50)] },
        [at + 40]: { shown: [end()] },
      })
      const planned = plannedBefore(published, at)
      const now = at + gap
      const inGap = planned.filter(
        (syllable) => onsetOf(syllable) >= at && onsetOf(syllable) < now
      )
      expect(inGap.length).toBeGreaterThan(0)
      expect(cancelsIn(published).filter(({ tick }) => tick === at)).toEqual(
        inGap.map(({ event }) => ({ tick: at, target: event.id }))
      )
      expect(cancelsIn(published).filter(({ tick }) => tick !== at)).toEqual([])
      expect(syllablesIn(published).filter(({ tick }) => tick >= at)).toEqual(
        []
      )
    }
  )

  test("an interrupt cancels exactly the syllables timed at its tick or later, and its text gets no closing figure", () => {
    const at = 40
    const cut = { ...busy, [at]: { interrupted: true as const } }
    const { published } = run(babbler, 300, {
      ...cut,
      [at + 1]: { shown: [end()] },
    })
    const planned = plannedBefore(published, at)
    const later = planned.filter((syllable) => onsetOf(syllable) >= at)
    expect(later.length).toBeGreaterThan(0)
    expect(cancelsIn(published)).toEqual(
      later.map(({ event }) => ({ tick: at, target: event.id }))
    )
    expect(syllablesIn(published).filter(({ tick }) => tick >= at)).toEqual([])
    const ended = run(babbler, 300, { ...busy, [at + 1]: { shown: [end()] } })
    expect(
      syllablesIn(ended.published).map(({ event }) => event.payload.role)
    ).toContain("ending")
  })

  test("an interrupt counts the pause from the last syllable it left, and closes its text", () => {
    const at = 40
    const { published, states } = run(babbler, 300, {
      ...busy,
      [at]: { interrupted: true },
    })
    const left = plannedBefore(published, at).filter(
      (syllable) => onsetOf(syllable) < at
    )
    const spoke = (state: EngineState) =>
      state.memory.find(({ key }) => key.kind === "spoke")?.until
    expect(spoke(states[at]!)).toBeGreaterThan(endOf(left.at(-1)!) + pause)
    expect(spoke(states[at + 1]!)).toBe(endOf(left.at(-1)!) + pause)
    expect(states[at + 1]!.babble.spoken).toBe(true)
    expect(states[at + 1]!.babble.utterance).toBeUndefined()
    expect(states[at + 1]!.babble.text).toBeUndefined()
  })

  test("a wake tick with an interrupt cancels what either names, once each", () => {
    const at = 40
    const gap = 4
    const { published } = run(babbler, 100, {
      ...busy,
      [at]: { interrupted: true, skippedTicks: gap },
    })
    const now = at + gap
    const named = plannedBefore(published, at).filter(
      (syllable) => onsetOf(syllable) >= at
    )
    expect(named.some((syllable) => onsetOf(syllable) < now)).toBe(true)
    expect(named.some((syllable) => onsetOf(syllable) >= now)).toBe(true)
    expect(cancelsIn(published)).toEqual(
      named.map(({ event }) => ({ tick: at, target: event.id }))
    )
  })

  test("a session.start wins over an interrupt on its tick", () => {
    const at = 40
    const restart = { events: [sessionStart], shown: [show(50)] }
    const alone = run(babbler, 200, { ...busy, [at]: restart })
    const both = run(babbler, 200, {
      ...busy,
      [at]: { ...restart, interrupted: true },
    })
    expect(both.published).toEqual(alone.published)
    expect(both.states).toEqual(alone.states)
  })

  test("a wake tick with a session.start cancels what either names, once each", () => {
    const at = 40
    const gap = 4
    const { published } = run(babbler, 100, {
      ...busy,
      [at]: { events: [sessionStart], skippedTicks: gap },
    })
    const now = at + gap
    const named = plannedBefore(published, at).filter(
      (syllable) => onsetOf(syllable) >= at
    )
    expect(named.some((syllable) => onsetOf(syllable) < now)).toBe(true)
    expect(named.some((syllable) => onsetOf(syllable) >= now)).toBe(true)
    expect(cancelsIn(published)).toEqual(
      named.map(({ event }) => ({ tick: at, target: event.id }))
    )
  })
})

describe("energy", () => {
  const lengthsAt = (lift: number) =>
    syllablesIn(
      run(lively(lift), 400, {
        0: { events: [turnStarted] },
        [settled]: { shown: [show(500)] },
        300: { shown: [end()] },
      }).published
    )
      .filter(({ tick }) => tick < 300)
      .map(({ event }) => event.payload)

  test("above the baseline shortens every syllable or leaves it, never under the floor, and draws the same roles and pitches", () => {
    const baseline = lengthsAt(0)
    const high = lengthsAt(0.5)
    const both = Math.min(baseline.length, high.length)
    expect(high.length).toBeGreaterThan(baseline.length)
    for (let i = 0; i < both; i++) {
      expect(high[i]!.lengthMs).toBeLessThanOrEqual(baseline[i]!.lengthMs)
      expect(high[i]!.lengthMs).toBeGreaterThanOrEqual(babbleDefaults.minMs)
      expect(high[i]!.role).toBe(baseline[i]!.role)
      expect(high[i]!.pitchStep).toBe(baseline[i]!.pitchStep)
    }
    expect(
      high.slice(0, both).some((s, i) => s.lengthMs < baseline[i]!.lengthMs)
    ).toBe(true)
  })

  test("below the baseline never lengthens an opening's syllable", () => {
    expect(lengthsAt(-0.5)).toEqual(lengthsAt(0))
  })

  const floor = Math.ceil((babbleDefaults.minMs * tickHz) / 1000)
  const capOf = (role: SyllableRole) =>
    (role === "passing"
      ? babbleDefaults.passingMs
      : babbleDefaults.accentedMs)[0] / babbleDefaults.minMs
  const inTicks = (lengthMs: number) => Math.round((lengthMs * tickHz) / 1000)
  /** Each opening syllable at `lift` beside its length drawn at the baseline. */
  const pairedAt = (lift: number) => {
    const drawn = lengthsAt(0)
    return lengthsAt(lift)
      .slice(0, drawn.length)
      .map((syllable, i) => ({
        ...syllable,
        drawn: inTicks(drawn[i]!.lengthMs),
      }))
  }
  const farAbove = 0.8

  test("far above the baseline shortens a passing syllable by its cap at most, so passing syllables keep their spread", () => {
    expect(1 + farAbove).toBeGreaterThan(capOf("passing") + 0.5)
    const paired = pairedAt(farAbove)
    const passing = paired.filter(({ role }) => role === "passing")
    expect(passing.length).toBeGreaterThan(5)
    expect(
      new Set(passing.map(({ lengthMs }) => lengthMs)).size
    ).toBeGreaterThan(1)
    for (const { lengthMs } of lengthsAt(farAbove)) {
      expect(lengthMs).toBeGreaterThanOrEqual(babbleDefaults.minMs)
    }
    for (const { lengthMs, drawn } of passing) {
      expect(inTicks(lengthMs)).toBeGreaterThanOrEqual(
        Math.round(drawn / capOf("passing"))
      )
    }
  })

  test("far above the baseline shortens an emphasized syllable by 1 plus the energy above it, under its own higher cap", () => {
    expect(1 + farAbove).toBeLessThan(capOf("emphasized"))
    const emphasized = pairedAt(farAbove).filter(
      ({ role }) => role === "emphasized"
    )
    expect(emphasized.length).toBeGreaterThan(0)
    for (const { lengthMs, drawn } of emphasized) {
      expect(inTicks(lengthMs)).toBe(
        Math.max(floor, Math.round(drawn / (1 + farAbove)))
      )
    }
  })

  test("under both caps divides each syllable's length by 1 plus the energy above the baseline", () => {
    const lift = 0.15
    expect(1 + lift).toBeLessThan(capOf("passing"))
    const paired = pairedAt(lift)
    expect(paired.length).toBeGreaterThan(5)
    for (const { lengthMs, drawn } of paired) {
      expect(inTicks(lengthMs)).toBe(
        Math.max(floor, Math.round(drawn / (1 + lift)))
      )
    }
  })

  test("far above the baseline at 30 ticks a second, where a capped length can round under it, holds every syllable to the floor", () => {
    const hz = 30
    const lengths = syllablesIn(
      run(
        lively(farAbove),
        200,
        { 0: { events: [turnStarted] }, 30: { shown: [show(500)] } },
        1,
        hz
      ).published
    ).map(({ event }) => event.payload.lengthMs)
    expect(lengths.length).toBeGreaterThan(5)
    const floorMs = (Math.ceil((babbleDefaults.minMs * hz) / 1000) * 1000) / hz
    expect(Math.min(...lengths)).toBe(floorMs)
  })
})

describe("what behaviors read", () => {
  const seen: Babble[][] = [[], []]
  const probe = (name: string, into: Babble[]): Behavior<null> => ({
    name,
    channels: {},
    init: () => null,
    step: (state, { babble }) => {
      into.push(babble)
      return { state, values: {} }
    },
  })
  const creature: Creature = {
    behaviors: seen.map((into, i) => probe(`probe${i}`, into)),
    babble: true,
  }
  const log = { ...script, 60: { skippedTicks: 4 } }
  const { published, states, lived } = run(creature, 900, log)

  test("is one frozen plan, the same for every behavior", () => {
    seen[0]!.forEach((babble, tick) => {
      expect(seen[1]![tick]).toBe(babble)
      expect(Object.isFrozen(babble)).toBe(true)
      expect(Object.isFrozen(babble.syllables)).toBe(true)
    })
  })

  test("speaks through an opening until it reaches the cap, never until its text ends, then through the closing figure", () => {
    const into: Babble[] = []
    const { published } = run(
      { behaviors: [probe("probe", into)], babble: true },
      400,
      { 0: { shown: [show(500)] }, 300: { shown: [end()] } }
    )
    const last = syllablesIn(published)
      .filter(({ tick }) => tick < 300)
      .at(-1)!
    const speaking = into.map((babble) => babble.speaking)
    expect(speaking.slice(1, last.tick + 1)).not.toContain(false)
    expect(speaking.slice(last.tick + 2, 301)).not.toContain(true)
    expect(speaking[301]).toBe(true)
  })

  test("is the syllables published before this tick and not cancelled by it or over, and whether an utterance is being planned, and nothing on a wake tick", () => {
    expect(seen[0]).toHaveLength(900)
    seen[0]!.forEach((babble, tick) => {
      const now = lived[tick]!
      const { skippedTicks = 0, events = [] }: Tick =
        log[tick as keyof typeof log] ?? {}
      const waking = skippedTicks > 0
      const restarted = events.includes(sessionStart)
      const cancelled = new Set(
        cancelsIn(published)
          .filter((cancel) => cancel.tick <= tick)
          .map(({ target }) => target)
      )
      const syllables = syllablesIn(published)
        .filter(
          (s) => s.tick < tick && !cancelled.has(s.event.id) && endOf(s) > now
        )
        .map((s) => ({
          startsIn: onsetOf(s) - now,
          ticks: lengthOf(s),
          role: s.event.payload.role,
        }))
      expect(babble, `tick ${tick}`).toEqual(
        waking
          ? { speaking: false, syllables: [] }
          : {
              speaking:
                !restarted && states[tick]!.babble.utterance !== undefined,
              syllables,
            }
      )
    })
    expect(seen[0]!.some(({ speaking }) => speaking)).toBe(true)
    expect(seen[0]!.some(({ syllables }) => syllables.length > 1)).toBe(true)
  })

  test.each<[string, Tick]>([
    ["a session.start", { events: [sessionStart] }],
    ["an interrupt", { interrupted: true }],
  ])(
    "on %s tick is only the syllables that already started, and no utterance",
    (_, cut) => {
      const into: Babble[] = []
      const at = 40
      const { published } = run(
        { behaviors: [probe("probe", into)], babble: true },
        at + 1,
        { 0: { shown: [show(300)] }, [at]: cut }
      )
      const before = syllablesIn(published).filter(({ tick }) => tick < at)
      const started = before.filter((s) => onsetOf(s) < at && endOf(s) > at)
      expect(started.length).toBeGreaterThan(0)
      expect(cancelsIn(published).map(({ target }) => target)).toEqual(
        before.filter((s) => onsetOf(s) >= at).map(({ event }) => event.id)
      )
      expect(cancelsIn(published).length).toBeGreaterThan(0)
      expect(into[at]).toEqual({
        speaking: false,
        syllables: started.map((s) => ({
          startsIn: onsetOf(s) - at,
          ticks: lengthOf(s),
          role: s.event.payload.role,
        })),
      })
    }
  )
})

test("a creature that doesn't opt in publishes nothing and leaves babble's state as it was", () => {
  const creature: Creature = { behaviors: [] }
  const { published, states } = run(creature, 900, script)
  expect(published).toEqual([])
  for (const state of states) {
    expect(state.babble).toEqual(states[0]!.babble)
    expect(state.memory.some(({ key }) => key.kind === "spoke")).toBe(false)
  }
})

describe("createState rejects", () => {
  test("a behavior named babble", () => {
    const named: Behavior<null> = {
      name: "babble",
      channels: {},
      init: () => null,
      step: (state) => ({ state, values: {} }),
    }
    expect(() =>
      createState({ behaviors: [named] }, { seed: 1, tickHz })
    ).toThrow("babble")
  })

  test("a clip named babble", () => {
    expect(() =>
      createState(
        { behaviors: [], clips: { babble: squint } },
        { seed: 1, tickHz }
      )
    ).toThrow("babble")
  })
})

test("away rolls maximum silence even for a lively first text and saves an unspent opening", () => {
  const creature = lively(1)
  const input = { events: [], intents: [], shown: [end(100)], skippedTicks: 0 }
  let speaks = 0
  for (let seed = 0; seed < 100; seed++) {
    const state = run(creature, settled, { 0: { events: [turnStarted] } }, seed)
      .states[settled]!
    const away = step(creature, state, { ...input, presence: "away" })
    const opens =
      nextRandom(state.babble.seed).value >= babbleDefaults.silenceBounds[1]
    expect(away.state.babble.spoken).toBe(opens)
    if (opens) speaks++
    else
      expect(
        step(creature, away.state, { ...input, presence: "here" }).state.babble
          .spoken
      ).toBe(true)
  }
  expect(speaks).toBeGreaterThan(0)
})

test("leaving during an utterance keeps its opening and closing figure", () => {
  const input = { events: [], intents: [], shown: [show(200)], skippedTicks: 0 }
  const state = step(
    babbler,
    createState(babbler, { seed: 1, tickHz }),
    input
  ).state
  for (const shown of [[show(20)], [end()]]) {
    expect(
      step(babbler, state, { ...input, shown, presence: "away" }).state.babble
    ).toEqual(step(babbler, state, { ...input, shown }).state.babble)
  }
})
