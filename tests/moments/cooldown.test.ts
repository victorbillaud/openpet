import { msToTicks } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { fixtureNames, loadFixture, momentsOf } from "../replay/replay.ts"

const fired = Object.fromEntries(
  fixtureNames().map((name) => [name, momentsOf(creature, loadFixture(name))])
)

describe.each(fixtureNames())("replaying %s", (name) => {
  test("no moment fires again within its cooldown", () => {
    const early = fired[name]!.filter(({ name: moment, lived }, i) =>
      fired[name]!.slice(0, i).some(
        (before) =>
          before.name === moment &&
          lived - before.lived <
            msToTicks(creature.moments![moment]!.cooldownMs, 60)
      )
    )
    expect(early).toEqual([])
  })
})

test("the demo creature fires both moments on the error streak", () => {
  expect(new Set(fired["error-streak"]!.map(({ name }) => name))).toEqual(
    new Set(["failingRepeatedly", "recovered"])
  )
})
