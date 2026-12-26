import { nextRandom, type Behavior, type Creature } from "@openpet/core"
import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import {
  fixtureNames,
  loadFixture,
  perFixture,
  playsOf,
  type Played,
} from "../replay/replay.ts"

const played = perFixture((name) => playsOf(creature, loadFixture(name)))
const picks = (log: readonly Played[]) =>
  log.map(({ tick, reaction }) => [tick, reaction])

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
