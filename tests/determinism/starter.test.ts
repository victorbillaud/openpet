import { serializeEvents, serializeTimeline } from "@openpet/testing"
import { expect, test } from "vitest"
import { creature as starter } from "../../examples/starter/creature.ts"
import { firstDifference } from "../first-difference.ts"
import { loadFixture, replay } from "../replay/replay.ts"

const fixtures = [
  "error-streak",
  "one-failure-recovers",
  "do-tags",
  "hidden-tab",
  "real-recording",
]

test.each(fixtures)(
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
