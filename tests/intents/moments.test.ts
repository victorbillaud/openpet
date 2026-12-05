import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import {
  fixtureNames,
  loadFixture,
  momentsOf,
  type Fixture,
} from "../replay/replay.ts"

const withText = fixtureNames().filter((name) => loadFixture(name).text)

test.each(withText)(
  "%s fires the same moments with and without its intents",
  (name) => {
    const fixture = loadFixture(name)
    expect(momentsOf(creature, fixture)).toEqual(
      momentsOf(creature, { ...fixture, text: [] })
    )
  }
)

test("a fixture with intents fires a moment, so the check above can fail", () => {
  expect(
    withText.some((name) => momentsOf(creature, loadFixture(name)).length > 0)
  ).toBe(true)
})

test("feel intents alone fire no moment", () => {
  const tags = ["slightly", "clearly", "strongly"]
    .flatMap((level) =>
      creature.intents!.feel!.map((emotion) => `<feel ${emotion} ${level}/>`)
    )
    .join(" ")
  const feelsOnly: Fixture = {
    seconds: 30,
    events: [[0, "session.start"]],
    text: [
      [1000, tags],
      [10_000, tags],
    ],
  }
  expect(momentsOf(creature, feelsOnly)).toEqual([])
})
