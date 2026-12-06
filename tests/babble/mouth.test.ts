import { lipsync, lipsyncDefaults, yawn } from "@openpet/behaviors"
import {
  createState,
  step,
  type Creature,
  type EngineState,
  type StepInput,
} from "@openpet/core"
import { beforeAll, describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import { fixtureNames, loadFixture, perFixture } from "../replay/replay.ts"
import {
  cancelledOf,
  stepped,
  syllablesOf,
  traced,
  traceOf,
  type Stepped,
} from "./stepped.ts"

const tickHz = 60
const { parted } = lipsyncDefaults
const mouthOf = (stepped: Stepped) =>
  stepped.frame.channels["face.mouthOpenness"]!
const lipsOf = (stepped: Stepped) => stepped.frame.channels[traceOf("lipsync")]!

const withText = fixtureNames().filter((name) => loadFixture(name).text)
const tracedDemo: Creature = {
  ...demo,
  behaviors: demo.behaviors.map((behavior) =>
    behavior.name === "lipsync" ? traced(behavior) : behavior
  ),
}
const steppedOf = perFixture((name) => stepped(tracedDemo, loadFixture(name)))

test("the demo creature moves its mouth with babble", () => {
  expect(demo.behaviors.map(({ name }) => name)).toContain("lipsync")
  expect(withText.length).toBeGreaterThan(0)
})

describe.each(withText)("the demo creature replaying %s", (name) => {
  let ticks: Stepped[]
  let indexOf: Map<number, number>
  beforeAll(() => {
    ticks = steppedOf(name)
    indexOf = new Map(ticks.map(({ now }, index) => [now, index]))
  })

  test("opens the mouth for each syllable on the frame of its presentation time, never a tick early or late", () => {
    const cancelled = cancelledOf(ticks)
    const shown = syllablesOf(ticks).filter(
      ({ event, onset, ticks: length }) =>
        !cancelled.has(event.id) && indexOf.has(onset + length - 1)
    )
    expect(shown.length).toBeGreaterThan(0)
    for (const { event } of shown) {
      const at = ticks.findIndex(({ frame }) => frame.timeMs === event.timeMs)
      expect(at, event.id).toBeGreaterThan(0)
      expect(lipsOf(ticks[at]!), event.id).toBeGreaterThan(parted)
      expect(lipsOf(ticks[at - 1]!), event.id).toBeLessThanOrEqual(parted)
      const quiet = (stepped: Stepped) =>
        stepped.before.player.play === undefined
      if (quiet(ticks[at - 1]!) && quiet(ticks[at]!)) {
        expect(mouthOf(ticks[at]!), event.id).toBeGreaterThan(parted)
        expect(mouthOf(ticks[at - 1]!), event.id).toBeLessThanOrEqual(parted)
      }
    }
  })

  test("never rests the mouth within an utterance, from the tick after it starts to its last syllable's last tick", () => {
    const cancelled = cancelledOf(ticks)
    const syllables = syllablesOf(ticks).filter(
      ({ event }) => !cancelled.has(event.id)
    )
    const planning = ticks.map(
      ({ after }) => after.babble.utterance !== undefined
    )
    let checked = 0
    planning.forEach((planned, start) => {
      if (!planned || planning[start - 1]) return
      let end = start
      while (planning[end]) end++
      const last = syllables
        .filter(({ index }) => index >= start && index < end)
        .at(-1)
      if (!last) return
      for (let lived = ticks[start]!.now + 1; ; lived++) {
        if (lived >= last.onset + last.ticks) break
        const index = indexOf.get(lived)
        if (index === undefined) break
        expect(mouthOf(ticks[index]!), `lived ${lived}`).toBeGreaterThanOrEqual(
          parted
        )
        checked++
      }
    })
    expect(checked).toBeGreaterThan(0)
  })
})

/** A text of `units` code units at `perSecond` from tick `from`, ended on the tick after its last. */
function streamed(units: number, from: number, perSecond = 55) {
  const shown = new Map<number, number>()
  for (let unit = 1; unit <= units; unit++) {
    const tick = from + Math.ceil((unit * tickHz) / perSecond)
    shown.set(tick, (shown.get(tick) ?? 0) + 1)
  }
  const last = Math.max(...shown.keys())
  return (tick: number): StepInput["shown"] =>
    tick === last + 1
      ? [{ units: 0, ended: true }]
      : shown.has(tick)
        ? [{ units: shown.get(tick)!, ended: false }]
        : []
}

const noInput = { events: [], intents: [], shown: [], skippedTicks: 0 }

/** `total` ticks of `creature` from seed 1, with `input` for each tick. */
function run(
  creature: Creature,
  total: number,
  input: (tick: number) => Partial<StepInput> = () => ({})
) {
  let state = createState(creature, { seed: 1, tickHz })
  const states: EngineState[] = []
  const mouth: number[] = []
  const syllables: { tick: number; onset: number; ticks: number }[] = []
  for (let tick = 0; tick < total; tick++) {
    const next = step(creature, state, { ...noInput, ...input(tick) })
    for (const event of next.events) {
      if (event.kind !== "syllable") continue
      syllables.push({
        tick,
        onset: Math.round((event.timeMs * tickHz) / 1000),
        ticks: Math.round((event.payload.lengthMs * tickHz) / 1000),
      })
    }
    mouth.push(next.frame.channels["face.mouthOpenness"]!)
    states.push(next.state)
    state = next.state
  }
  return { states, mouth, syllables }
}

test("the mouth rests between a long text's opening and its closing figure", () => {
  const text = streamed(500, 0)
  const ended = Array.from({ length: 1000 }, (_, tick) => tick).find(
    (tick) => text(tick)[0]?.ended
  )!
  const { mouth, syllables } = run(
    { behaviors: [lipsync()], babble: true },
    ended + 100,
    (tick) => ({ shown: text(tick) })
  )
  const opening = syllables.filter(({ tick }) => tick < ended)
  const closing = syllables.filter(({ tick }) => tick >= ended)
  expect(closing).toHaveLength(2)
  const last = opening.at(-1)!
  const rest = mouth.slice(last.onset + last.ticks, ended + 1)
  expect(rest.length).toBeGreaterThan(5 * tickHz)
  expect(rest.every((value) => value === 0)).toBe(true)
  expect(mouth[last.onset + last.ticks - 1]).toBe(parted)
  expect(mouth[ended + 1]).toBe(parted)
})

describe("the real yawn", () => {
  const yawnAfterMs = 1000
  const yawner = yawn({
    minIntervalMs: yawnAfterMs,
    maxIntervalMs: yawnAfterMs,
  })
  const creature: Creature = { behaviors: [lipsync(), yawner], babble: true }
  const holds = (state: EngineState) => Object.hasOwn(state.claims, "yawn")
  const asking = (state: EngineState) =>
    (state.behaviors.yawn as { phase: string }).phase === "asking"

  test("asking during an utterance is refused until the utterance ends, then granted on the first tick the mouth rests", () => {
    const alone = run(creature, 200)
    const asks = alone.states.findIndex(asking)
    expect(alone.states.findIndex(holds)).toBe(asks + 1)

    const slowly = streamed(40, 10, 12)
    const { states, mouth, syllables } = run(creature, 400, (tick) => ({
      shown: slowly(tick),
    }))
    expect(states.findIndex(asking)).toBe(asks)
    const last = syllables.at(-1)!
    const rests = mouth.findIndex((value, tick) => tick > asks && value === 0)
    expect(rests).toBe(last.onset + last.ticks)
    const silent = (tick: number) =>
      !syllables.some(
        ({ onset, ticks }) => onset <= tick && tick < onset + ticks
      )
    const between = Array.from({ length: rests - asks }, (_, i) => asks + i)
    expect(between.filter(silent).length).toBeGreaterThan(10)
    expect(states.slice(0, rests).some(holds)).toBe(false)
    expect(holds(states[rests]!)).toBe(true)
  })

  test("holding the mouth blocks a text's opening and its closing figure", () => {
    const text = streamed(40, 0)
    const free = run({ behaviors: [lipsync()], babble: true }, 300, (tick) => ({
      shown: text(tick - 100),
    }))
    expect(free.syllables.length).toBeGreaterThan(2)
    const yawning = run(creature, 300, (tick) => ({ shown: text(tick - 100) }))
    expect(holds(yawning.states[100]!)).toBe(true)
    expect(yawning.syllables).toEqual([])
  })
})

describe("the demo's brighten", () => {
  const brighten = { brighten: demo.clips!.brighten! }
  const creature: Creature = {
    behaviors: [lipsync()],
    babble: true,
    clips: brighten,
    intents: { do: ["brighten"] },
  }

  test("playing blocks a text's opening and its closing figure", () => {
    const text = streamed(40, 20)
    const free = run(creature, 200, (tick) => ({ shown: text(tick) }))
    expect(free.syllables.length).toBeGreaterThan(2)
    const playing = run(creature, 200, (tick) => ({
      shown: text(tick),
      intents: tick === 10 ? [{ verb: "do", clip: "brighten" }] : [],
    }))
    expect(playing.states[20]!.player.play?.clip).toBe("brighten")
    expect(playing.syllables).toEqual([])
  })

  test("drops do-tags' first closing figure: its do tag plays brighten when the text ends", () => {
    const ticks = steppedOf("do-tags")
    const ends = ticks.flatMap(({ input }, index) =>
      input.shown.some(({ ended }) => ended) ? [index] : []
    )
    const [first, second] = ends
    const syllables = syllablesOf(ticks)
    expect(syllables.some(({ index }) => index < first!)).toBe(true)
    expect(ticks[first!]!.after.player.play?.clip).toBe("brighten")
    expect(
      syllables.filter(({ index }) => index >= first! && index <= second!)
    ).toEqual([])
  })
})
