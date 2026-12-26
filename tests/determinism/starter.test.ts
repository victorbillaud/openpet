import { serializeEvents, serializeTimeline } from "@openpet/testing"
import { expect, test } from "vitest"
import { creature as starter } from "../../examples/starter/creature.ts"
import { firstDifference } from "../first-difference.ts"
import { fixtureNames, loadFixture, replay } from "../replay/replay.ts"

test.each(fixtureNames())(
  "replaying %s with the starter creature gives the same frames and events twice",
  (name) => {
    const [first, second] = [1, 2].map(() =>
      replay(starter, loadFixture(name), 7)
    )
    expect(
      firstDifference(serializeTimeline(second!), serializeTimeline(first!))
    ).toBeUndefined()
    expect(
      firstDifference(serializeEvents(second!), serializeEvents(first!))
    ).toBeUndefined()
  }
)
