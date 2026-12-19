import {
  clipDefaults,
  defaultTickHz,
  msToTicks,
  nextRandom,
  selectionDefaults,
  type Behavior,
  type Creature,
} from "@openpet/core"
import { beforeAll, describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import {
  fixtureNames,
  loadFixture,
  momentsOf,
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

describe.each(fixtureNames())("replaying %s", (name) => {
  let log: Played[]
  beforeAll(() => {
    log = played(name)
  })

  test("no reaction plays like a broken record", () => {
    expect(brokenRecord(log, tickHz)).toEqual([])
  })

  test("no event triggers two reactions", () => {
    expect(reReacting(log)).toEqual([])
  })

  test("every size lies within its bounds", () => {
    const [smallest, largest] = clipDefaults.sizeBounds
    for (const { size } of log) {
      expect(size).toBeGreaterThanOrEqual(smallest)
      expect(size).toBeLessThanOrEqual(largest)
    }
  })

  test("every factor lies within its bounds", () => {
    const [low, high] = clipDefaults.factorBounds
    for (const { factor } of log) {
      expect(factor).toBeGreaterThanOrEqual(low)
      expect(factor).toBeLessThanOrEqual(high)
    }
  })
})

test("every play of one clip shows for the same number of ticks", () => {
  const lengths = new Map<string, Set<number>>()
  for (const log of fixtureNames().map(played)) {
    for (const { reaction, length } of log) {
      lengths.set(reaction, (lengths.get(reaction) ?? new Set()).add(length))
    }
  }
  expect([...lengths.keys()].sort()).toEqual(["brighten", "relief", "wince"])
  for (const [clip, each] of lengths) expect([...each], clip).toHaveLength(1)
})

test("no two plays of one clip in a session show the same motion, over several seeds", () => {
  let repeats = 0
  for (const seed of [7, 1, 2, 3]) {
    for (const name of fixtureNames()) {
      const log =
        seed === 7 ? played(name) : playsOf(creature, loadFixture(name), seed)
      const scales = new Map<string, number[]>()
      for (const { reaction, size, factor } of log) {
        scales.set(reaction, [...(scales.get(reaction) ?? []), size * factor])
      }
      for (const [clip, each] of scales) {
        repeats += each.length - 1
        expect(new Set(each).size, `${name} at seed ${seed}, ${clip}`).toBe(
          each.length
        )
      }
    }
  }
  expect(repeats).toBeGreaterThan(0)
}, 120_000)

describe.each(fixtureNames().filter((name) => loadFixture(name).text))(
  "%s without its text",
  (name) => {
    test("plays the same reactions on the same ticks: a feel changes only their size", () => {
      const silent = { ...loadFixture(name), text: [] }
      expect(picks(playsOf(creature, silent))).toEqual(picks(played(name)))
    })
  }
)

const withoutDos = (fixture: Fixture): Fixture => ({
  ...fixture,
  text: fixture.text?.map(([atMs, text]) => [
    atMs,
    text.replace(/<\/?do\b[^>]*>/g, ""),
  ]),
})

describe.each(
  fixtureNames().filter((name) =>
    loadFixture(name).text?.some(([, text]) => text.includes("<do"))
  )
)("%s without its do tags", (name) => {
  test("plays the same reactions on the same ticks, at the same size and factor", () => {
    const fixture = loadFixture(name)
    expect(withoutDos(fixture)).not.toEqual(fixture)
    const shown = (log: readonly Played[]) =>
      log.map(({ tick, reaction, size, factor }) => ({
        tick,
        reaction,
        size,
        factor,
      }))
    expect(shown(playsOf(creature, withoutDos(fixture)))).toEqual(
      shown(played(name))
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

test("adding an unrelated behavior changes no pick and no factor", () => {
  const noise: Behavior<number> = {
    name: "noise",
    channels: {
      "body.noise": { range: [0, 1], blend: "add", interpolation: "linear" },
    },
    init: (seed) => seed,
    step: (seed) => {
      const next = nextRandom(seed)
      return { state: next.seed, values: { "body.noise": next.value } }
    },
  }
  const crowded: Creature = {
    ...creature,
    behaviors: [...creature.behaviors, noise],
  }
  for (const name of fixtureNames()) {
    expect(playsOf(crowded, loadFixture(name))).toEqual(played(name))
  }
}, 60_000)

test("removing sigh changes no factor, while the same clips play on the same ticks", () => {
  const calmer: Creature = {
    ...creature,
    behaviors: creature.behaviors.filter(({ name }) => name !== "sigh"),
  }
  expect(calmer.behaviors).toHaveLength(creature.behaviors.length - 1)
  for (const name of fixtureNames()) {
    const log = playsOf(calmer, loadFixture(name))
    expect(picks(log), name).toEqual(picks(played(name)))
    expect(
      log.map(({ factor }) => factor),
      name
    ).toEqual(played(name).map(({ factor }) => factor))
  }
}, 60_000)

test("session-c fires recovered at least 3 times outside the pause", () => {
  let last = Number.NEGATIVE_INFINITY
  let apart = 0
  for (const { name, lived } of momentsOf(creature, loadFixture("session-c"))) {
    if (name !== "recovered" || lived - last < pauseTicks) continue
    apart++
    last = lived
  }
  expect(apart).toBeGreaterThanOrEqual(3)
})

// Seed 7 is the snapshot seed, and there session-a plays recovered twice,
// 35 s apart, so the bag and the broken-record check run on real timing.
test("session-a at seed 7 plays recovered twice, a different reaction each time", () => {
  const recovered = played("session-a").filter(
    ({ moment }) => moment === "recovered"
  )
  expect(recovered).toHaveLength(2)
  expect(recovered[1]!.reaction).not.toBe(recovered[0]!.reaction)
  expect(recovered[1]!.eligible).toHaveLength(2)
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
