import {
  clipDefaults,
  defaultTickHz,
  msToTicks,
  selectionDefaults,
} from "@openpet/core"
import { beforeAll, describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import {
  fixtureNames,
  loadFixture,
  perFixture,
  playsOf,
  type Fixture,
  type Played,
} from "../replay/replay.ts"
import { brokenRecord, reReacting } from "./anti-patterns.ts"

const tickHz = defaultTickHz
const pauseTicks = msToTicks(selectionDefaults.pauseMs, tickHz)
const played = perFixture((name) => playsOf(creature, loadFixture(name)))
const picks = (log: readonly Played[]) =>
  log.map(({ tick, reaction }) => [tick, reaction])

const canReact = fixtureNames().filter((name) => {
  const types = loadFixture(name).events.map(([, type]) => type)
  return types.includes("tool.failed") && types.includes("tool.succeeded")
})

describe.each(canReact)("replaying %s", (name) => {
  let log: Played[]
  beforeAll(() => {
    log = played(name)
  })

  test("no reaction plays like a broken record", () => {
    expect(brokenRecord(log, tickHz)).toEqual([])
  })

  test("every factor lies within its bounds", () => {
    const [low, high] = clipDefaults.factorBounds
    for (const { factor } of log) {
      expect(factor).toBeGreaterThanOrEqual(low)
      expect(factor).toBeLessThanOrEqual(high)
    }
  })

  test("no event triggers two reactions", () => {
    expect(reReacting(log)).toEqual([])
  })
})

const recoveringTexts = ["do-tags", "feel-tags"] as const

describe.each(recoveringTexts)("%s without its text", (name) => {
  test("plays the same reactions on the same ticks: a feel changes only their size", () => {
    const silent = { ...loadFixture(name), text: [] }
    expect(picks(playsOf(creature, silent))).toEqual(picks(played(name)))
  })
})

const withoutDos = (fixture: Fixture): Fixture => ({
  ...fixture,
  text: fixture.text?.map(([atMs, text]) => [
    atMs,
    text.replace(/<\/?do\b[^>]*>/g, ""),
  ]),
})

describe("do-tags without its do tags", () => {
  test("plays the same reactions on the same ticks, at the same size and factor", () => {
    const fixture = loadFixture("do-tags")
    expect(withoutDos(fixture)).not.toEqual(fixture)
    const shown = (log: readonly Played[]) =>
      log.map(({ tick, reaction, size, factor }) => ({
        tick,
        reaction,
        size,
        factor,
      }))
    expect(shown(playsOf(creature, withoutDos(fixture)))).toEqual(
      shown(played("do-tags"))
    )
  })
})

describe("a feel before a recovery", () => {
  const recovery = loadFixture("one-failure-recovers")
  const feeling = (emotion: string): Fixture => ({
    ...recovery,
    text: [[6800, `<feel ${emotion} strongly/>Nice.`]],
  })
  let plain: Played[]
  beforeAll(() => {
    plain = played("one-failure-recovers")
  })

  test("grows the reaction when it pulls along it, and shrinks it but never stops it when it pulls against", () => {
    const along = playsOf(creature, feeling("pleased"))
    const against = playsOf(creature, feeling("concerned"))
    expect(plain).toHaveLength(1)
    expect(picks(along)).toEqual(picks(plain))
    expect(picks(against)).toEqual(picks(plain))
    expect(along[0]!.size).toBeGreaterThan(plain[0]!.size)
    expect(against[0]!.size).toBeLessThan(plain[0]!.size)
    expect(against[0]!.size).toBeGreaterThanOrEqual(0.5)
  })
})

test("a seed change can change the pick", () => {
  const recovery = loadFixture("one-failure-recovers")
  const first = Array.from(
    { length: 12 },
    (_, i) => playsOf(creature, recovery, i + 1)[0]!.reaction
  )
  expect(new Set(first)).toEqual(new Set(["relief", "brighten"]))
})

describe("the anti-pattern checks", () => {
  const play = (
    lived: number,
    reaction: string,
    cause: string,
    eligible = ["relief", "brighten"]
  ): Played => ({
    tick: lived,
    lived,
    moment: "recovered",
    reaction,
    size: 1,
    factor: 1,
    length: 1,
    cause,
    eligible,
  })

  test("catch a reaction played again within the gap", () => {
    const log = [play(0, "relief", "a"), play(pauseTicks - 1, "relief", "b")]
    expect(brokenRecord(log, tickHz)).toEqual([log[1]])
  })

  test("catch a reaction played twice in a row while another was eligible", () => {
    const log = [play(0, "relief", "a"), play(2 * pauseTicks, "relief", "b")]
    expect(brokenRecord(log, tickHz)).toEqual([log[1]])
  })

  test("let a reaction repeat when it was the only one eligible", () => {
    const log = [
      play(0, "relief", "a"),
      play(2 * pauseTicks, "relief", "b", ["relief"]),
    ]
    expect(brokenRecord(log, tickHz)).toEqual([])
  })

  test("catch one event triggering two reactions", () => {
    const log = [play(0, "relief", "a"), play(1, "brighten", "a")]
    expect(reReacting(log)).toEqual([log[1]])
  })
})
