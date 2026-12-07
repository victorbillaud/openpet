import type { Syllable } from "@openpet/contract"
import { beforeAll, describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import { fixtureNames, loadFixture, perFixture } from "../replay/replay.ts"
import {
  emphasisShare,
  maxEmphasisShare,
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

  test("emphasizes at most `maxEmphasisShare` of its opening syllables, pooled", () => {
    const openings = runs.flatMap((played) =>
      played.flatMap(({ event, opening }) => (opening ? [event] : []))
    )
    expect(openings.length).toBeGreaterThan(2000)
    expect(emphasisShare(openings)).toBeLessThanOrEqual(maxEmphasisShare)
  })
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
