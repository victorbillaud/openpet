import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { fixtureNames, loadFixture, playsOf } from "../replay/replay.ts"

test("no two plays of one clip in a session show the same motion, over several seeds", () => {
  let repeats = 0
  for (const seed of [7, 1, 2, 3]) {
    for (const name of fixtureNames()) {
      const log = playsOf(creature, loadFixture(name), seed)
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
