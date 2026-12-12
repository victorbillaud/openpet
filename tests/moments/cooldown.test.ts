import { msToTicks } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import {
  fixtureNames,
  loadFixture,
  momentsOf,
  perFixture,
  type Fixture,
} from "../replay/replay.ts"

const fired = perFixture((name) => momentsOf(creature, loadFixture(name)))

describe.each(fixtureNames())("replaying %s", (name) => {
  test("no moment fires again within its cooldown", () => {
    const early = fired(name).filter(({ name: moment, lived }, i) =>
      fired(name)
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
})

test("a moment fired before a session.start in the same tick is not reported", () => {
  const recovery: Fixture = {
    seconds: 3,
    events: [
      [0, "session.start"],
      [1000, "tool.failed", "t1"],
      [1500, "tool.started", "t2"],
      [2000, "tool.succeeded", "t2"],
    ],
  }
  const cut: Fixture = {
    ...recovery,
    events: [...recovery.events, [2000, "session.start"]],
  }
  expect(momentsOf(creature, recovery).map(({ name }) => name)).toEqual([
    "recovered",
  ])
  expect(momentsOf(creature, cut)).toEqual([])
})

test("the demo creature fires both moments on the error streak", () => {
  expect(new Set(fired("error-streak").map(({ name }) => name))).toEqual(
    new Set(["failingRepeatedly", "recovered"])
  )
})
