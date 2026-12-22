import type { Syllable, SyllableEvent } from "@openpet/contract"
import {
  createState,
  defaultTickHz,
  msToTicks,
  planningHorizonMs,
  step,
  type Creature,
} from "@openpet/core"
import { beforeAll, describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import { fixtureNames, loadFixture, perFixture } from "../replay/replay.ts"
import {
  emphasisShare,
  maxEmphasisShare,
  overlappingSyllables,
  repeatedSyllables,
} from "./anti-patterns.ts"
import { playedOf, stepped } from "./stepped.ts"

const withText = fixtureNames().filter((name) => loadFixture(name).text)
const steppedOf = perFixture((name) => stepped(demo, loadFixture(name)))

describe.each(withText)("replaying %s", (name) => {
  test("no syllable repeats the role and pitch step of the one before it", () => {
    const played = playedOf(steppedOf(name)).map(({ event }) => event)
    expect(played.length).toBeGreaterThan(1)
    expect(repeatedSyllables(played)).toEqual([])
  })

  test("no two syllables overlap", () => {
    expect(overlappingSyllables(playedOf(steppedOf(name)))).toEqual([])
  })
})

describe("every fixture with text at seeds 0 to 40", () => {
  let runs: ReturnType<typeof playedOf>[]
  beforeAll(() => {
    runs = withText.flatMap((name) =>
      Array.from({ length: 41 }, (_, seed) =>
        playedOf(stepped(demo, loadFixture(name), seed))
      )
    )
  })

  test("never repeats a syllable", () => {
    for (const played of runs) {
      expect(repeatedSyllables(played.map(({ event }) => event))).toEqual([])
    }
  })

  test("never overlaps two syllables", () => {
    for (const played of runs) {
      expect(overlappingSyllables(played)).toEqual([])
    }
  })

  test("emphasizes at most `maxEmphasisShare` of its opening syllables, pooled", () => {
    const openings = runs.flatMap((played) =>
      played.flatMap(({ event, opening }) => (opening ? [event] : []))
    )
    expect(openings.length).toBeGreaterThan(2000)
    expect(emphasisShare(openings)).toBeLessThanOrEqual(maxEmphasisShare)
  })
})

test("a session.start one tick into a syllable longer than the planning horizon, with text shown at once: the new opening doesn't overlap it", () => {
  const creature: Creature = { behaviors: [], babble: true }
  const tickHz = defaultTickHz
  const toTicks = (ms: number) => Math.round((ms * tickHz) / 1000)
  /** The syllables played over 100 ticks of a text shown at once, and again on a `session.start` at `restart`. */
  const playedAt = (seed: number, restart?: number) => {
    let state = createState(creature, { seed, tickHz })
    const syllables: SyllableEvent[] = []
    const cancelled = new Set<string>()
    for (let tick = 0; tick < 100; tick++) {
      const next = step(creature, state, {
        events: tick === restart ? [{ type: "session.start" }] : [],
        intents: [],
        shown:
          tick === 0 || tick === restart ? [{ units: 300, ended: false }] : [],
        skippedTicks: 0,
      })
      for (const event of next.events) {
        if (event.kind === "syllable") syllables.push(event)
        else if (event.kind === "cancel") cancelled.add(event.payload.target)
      }
      state = next.state
    }
    return syllables
      .filter(({ id }) => !cancelled.has(id))
      .map((event) => ({
        event,
        onset: toTicks(event.timeMs),
        ticks: toTicks(event.payload.lengthMs),
      }))
  }
  let checked = 0
  for (let seed = 0; seed < 50; seed++) {
    const long = playedAt(seed).find(
      ({ onset, ticks }) =>
        onset < 60 && ticks > msToTicks(planningHorizonMs, tickHz) + 1
    )
    if (!long) continue
    const played = playedAt(seed, long.onset + 1)
    expect(played).toContainEqual(long)
    expect(played.at(-1)!.onset).toBeGreaterThan(long.onset)
    expect(overlappingSyllables(played), `seed ${seed}`).toEqual([])
    checked++
  }
  expect(checked).toBeGreaterThan(10)
})

describe("the repeated-syllable check", () => {
  const syllable = (role: Syllable["role"], pitchStep: number) => ({
    payload: { lengthMs: 150, role, pitchStep } satisfies Syllable,
  })

  test("lets neighbours share a role or a pitch step, never both", () => {
    expect(
      repeatedSyllables([
        syllable("passing", 2),
        syllable("emphasized", 2),
        syllable("emphasized", 3),
        syllable("passing", 2),
      ])
    ).toEqual([])
  })

  test("catches each syllable that repeats the one before it, and no syllable further back", () => {
    const repeat = syllable("passing", 1)
    const again = syllable("passing", 1)
    expect(
      repeatedSyllables([
        syllable("passing", 1),
        repeat,
        again,
        syllable("ending", -1),
        syllable("passing", 1),
      ])
    ).toEqual([repeat, again])
  })

  test("counts the share of syllables that are emphasized", () => {
    expect(
      emphasisShare([
        syllable("emphasized", 2),
        syllable("passing", 0),
        syllable("passing", 1),
        syllable("passing", 0),
      ])
    ).toBe(maxEmphasisShare)
  })
})

describe("the overlap check", () => {
  const syllable = (onset: number, ticks: number) => ({ onset, ticks })

  test("lets a syllable start as the one before it ends", () => {
    expect(overlappingSyllables([syllable(0, 9), syllable(9, 12)])).toEqual([])
  })

  test("catches a syllable that starts before an earlier one ends, the one before it or not", () => {
    const early = syllable(8, 3)
    const inside = syllable(13, 1)
    const under = syllable(15, 6)
    expect(
      overlappingSyllables([
        syllable(0, 9),
        early,
        syllable(12, 12),
        inside,
        under,
      ])
    ).toEqual([early, inside, under])
  })
})
