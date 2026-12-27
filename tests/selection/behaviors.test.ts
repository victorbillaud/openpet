import { nextRandom, type Behavior, type Creature } from "@openpet/core"
import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { loadFixture, playsOf } from "../replay/replay.ts"

/** Short fixtures that each play a clip at every seed below. */
const fixtures = [
  "do-tags",
  "error-streak",
  "feel-tags",
  "one-failure-recovers",
  "parallel-probe",
]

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
  for (const name of fixtures) {
    for (const seed of [1, 2, 7]) {
      const played = playsOf(creature, loadFixture(name), seed)
      expect(played, `${name} at seed ${seed}`).not.toEqual([])
      expect(playsOf(crowded, loadFixture(name), seed)).toEqual(played)
    }
  }
})
