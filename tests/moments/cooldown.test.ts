import { msToTicks } from "@openpet/core"
import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { loadFixture, momentsOf, perFixture } from "../replay/replay.ts"

const fired = perFixture((name) => momentsOf(creature, loadFixture(name)))

test("no moment fires again within its cooldown on the error streak", () => {
  const early = fired("error-streak").filter(({ name: moment, lived }, i) =>
    fired("error-streak")
      .slice(0, i)
      .some(
        (before) =>
          before.name === moment &&
          lived - before.lived <
            msToTicks(creature.moments![moment]!.cooldownMs, 60)
      )
  )
  expect(early).toEqual([])
})

test("the demo creature fires both moments on the error streak", () => {
  expect(new Set(fired("error-streak").map(({ name }) => name))).toEqual(
    new Set(["failingRepeatedly", "recovered"])
  )
})
